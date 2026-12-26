import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import ApiError from '../utils/ApiError.js';
import { sendOutreachBatch } from './mailService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads/campaigns');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getNextUtcDayRun(now = new Date()) {
  // 00:05 UTC the next day so the daily sending limit has cleanly reset
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5, 0, 0)
  );
}

export async function saveCampaignAttachmentFile(file) {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}.pdf`;
  const targetPath = path.join(UPLOADS_DIR, filename);
  await fs.writeFile(targetPath, file.buffer);
  return {
    filename,
    originalname: path.basename(file.originalname || 'presentation.pdf'),
    contentType: 'application/pdf',
    size: file.size || file.buffer.length,
    uploadedAt: new Date(),
  };
}

export async function loadCampaignAttachment(attachmentMeta) {
  if (!attachmentMeta) return null;

  // Prefer persistent MongoDB Buffer (works on Vercel serverless & any cloud host)
  if (Buffer.isBuffer(attachmentMeta.data) && attachmentMeta.data.length > 0) {
    return {
      originalname: attachmentMeta.originalname || 'presentation.pdf',
      contentType: attachmentMeta.contentType || 'application/pdf',
      buffer: attachmentMeta.data,
    };
  }

  // Fallback for legacy disk-stored attachments
  if (!attachmentMeta.filename) return null;
  const safeName = path.basename(attachmentMeta.filename);
  const fullPath = path.join(UPLOADS_DIR, safeName);
  try {
    const buffer = await fs.readFile(fullPath);
    return {
      originalname: attachmentMeta.originalname || 'presentation.pdf',
      contentType: attachmentMeta.contentType || 'application/pdf',
      buffer,
    };
  } catch {
    return null;
  }
}

export function getCampaignAttachmentPath(attachmentMeta) {
  if (!attachmentMeta?.filename) return null;
  return path.join(UPLOADS_DIR, path.basename(attachmentMeta.filename));
}

export async function deleteCampaignAttachmentFile(attachmentMeta) {
  const fullPath = getCampaignAttachmentPath(attachmentMeta);
  if (!fullPath) return;
  await fs.unlink(fullPath).catch(() => {});
}

export function buildAudienceFilter(targetFilter = {}, recipientIds = []) {
  if (Array.isArray(recipientIds) && recipientIds.length > 0) {
    return { _id: { $in: recipientIds } };
  }

  const filter = {};
  if (targetFilter.emailStatus && targetFilter.emailStatus !== 'all') {
    filter.emailStatus = targetFilter.emailStatus.trim().toLowerCase();
  }
  if (targetFilter.type && targetFilter.type !== 'all') {
    filter.type = targetFilter.type.trim().toLowerCase();
  }
  if (targetFilter.classification && targetFilter.classification !== 'all') {
    const cls = targetFilter.classification.trim().toLowerCase();
    filter.classification = cls === 'unclassified' ? '' : cls;
  }
  if (targetFilter.source && targetFilter.source !== 'all') {
    filter.source = targetFilter.source.trim().toLowerCase();
  }
  if (targetFilter.country && targetFilter.country !== 'all') {
    filter.country = new RegExp(`^${escapeRegex(targetFilter.country.trim())}$`, 'i');
  }

  // Always exclude unsubscribed leads from campaign audiences
  filter.unsubscribed = { $ne: true };
  return filter;
}

export async function countAudienceLeads(targetFilter = {}, recipientIds = []) {
  const filter = buildAudienceFilter(targetFilter, recipientIds);
  const [total, eligible] = await Promise.all([
    Lead.countDocuments(filter),
    Lead.countDocuments({
      ...filter,
      email: { $ne: '' },
      emailStatus: 'valid',
      contacted: { $ne: true },
      unsubscribed: { $ne: true },
    }),
  ]);
  return { total, eligible };
}

export function normalizeSteps(steps = [], existingSteps = []) {
  if (!Array.isArray(steps)) return [];
  return steps
    .map((step, index) => {
      const prev = existingSteps[index];
      return {
        stepNumber: index + 1,
        delayDays: Math.max(0, Number.parseInt(step?.delayDays, 10) || 0),
        subject: String(step?.subject || '').trim(),
        body: String(step?.body || '').trim(),
        templateId: step?.templateId || null,
        sentCount: Math.max(0, Number.parseInt(step?.sentCount ?? prev?.sentCount, 10) || 0),
        attemptedLeadIds: Array.isArray(prev?.attemptedLeadIds) ? prev.attemptedLeadIds : [],
        lastSentAt: step?.lastSentAt || prev?.lastSentAt || null,
      };
    })
    .filter((step) => step.subject && step.body);
}

// Pure helper exported for deterministic testing of daily-limit step advancement
export function decideNextStepState({
  currentStepNumber,
  steps,
  stepIndex,
  attemptedSet,
  allAudienceCount,
  hitDailyLimit,
  now = new Date(),
}) {
  const remainingCount = Math.max(0, allAudienceCount - attemptedSet.size);

  if (hitDailyLimit || remainingCount > 0) {
    // Stay on the SAME step until every audience lead has been tried
    return {
      status: 'scheduled',
      currentStep: currentStepNumber,
      nextRunAt: getNextUtcDayRun(now),
      remainingCount,
      waitingForDailyLimit: Boolean(hitDailyLimit),
    };
  }

  const nextStep = steps[stepIndex + 1];
  if (nextStep) {
    return {
      status: 'active',
      currentStep: nextStep.stepNumber,
      nextRunAt: new Date(now.getTime() + (nextStep.delayDays || 1) * 86400000),
      remainingCount: 0,
      waitingForDailyLimit: false,
    };
  }

  return {
    status: 'completed',
    currentStep: currentStepNumber,
    nextRunAt: null,
    remainingCount: 0,
    waitingForDailyLimit: false,
  };
}

export async function executeCampaignStep(campaignId, stepNumber = null, options = {}) {
  const campaign = await Campaign.findById(campaignId).select('+attachment.data');
  if (!campaign) {
    throw new ApiError(404, 'Campaign not found');
  }

  if (!Array.isArray(campaign.steps) || campaign.steps.length === 0) {
    throw new ApiError(400, 'Campaign has no sequence steps to execute');
  }

  const targetStepNumber = stepNumber || campaign.currentStep || 1;
  const stepIndex = campaign.steps.findIndex((s) => s.stepNumber === targetStepNumber);
  if (stepIndex === -1) {
    throw new ApiError(404, `Sequence step ${targetStepNumber} not found`);
  }

  const step = campaign.steps[stepIndex];
  const filter = buildAudienceFilter(campaign.targetFilter, campaign.recipientIds);
  const allAudienceLeads = await Lead.find(filter).lean();

  if (allAudienceLeads.length === 0) {
    throw new ApiError(400, 'No leads match this campaign target audience');
  }

  const attemptedSet = new Set((step.attemptedLeadIds || []).map((id) => String(id)));
  const untriedLeads = allAudienceLeads.filter((lead) => !attemptedSet.has(String(lead._id)));

  // Allow follow-up steps (stepNumber > 1) to reach previously contacted valid subscribed leads
  const preparedLeads =
    targetStepNumber > 1
      ? untriedLeads.map((lead) => ({ ...lead, contacted: false }))
      : untriedLeads;

  const attachment =
    options.attachment !== undefined
      ? options.attachment
      : await loadCampaignAttachment(campaign.attachment);

  const summary =
    preparedLeads.length > 0
      ? await sendOutreachBatch({
          leads: preparedLeads,
          subject: step.subject,
          message: step.body,
          attachment,
          ...options,
        })
      : {
          sent: 0,
          skipped: 0,
          failed: 0,
          hitDailyLimit: false,
          results: [],
        };

  // Mark every lead tried/sent/permanently-ineligible, NEVER marking daily_limit skips
  for (const res of summary.results) {
    if (res.skipCode !== 'daily_limit') {
      attemptedSet.add(String(res.leadId));
    }
  }

  const now = new Date();
  campaign.steps[stepIndex].attemptedLeadIds = Array.from(attemptedSet);
  campaign.steps[stepIndex].sentCount += summary.sent;
  if (summary.sent > 0) {
    campaign.steps[stepIndex].lastSentAt = now;
  }
  campaign.lastRunAt = now;
  campaign.stats.totalRecipients = allAudienceLeads.length;
  campaign.stats.sent += summary.sent;
  campaign.stats.skipped += summary.skipped;
  campaign.stats.failed += summary.failed;

  const transition = decideNextStepState({
    currentStepNumber: targetStepNumber,
    steps: campaign.steps,
    stepIndex,
    attemptedSet,
    allAudienceCount: allAudienceLeads.length,
    hitDailyLimit: summary.hitDailyLimit,
    now,
  });

  campaign.status = transition.status;
  campaign.currentStep = transition.currentStep;
  campaign.nextRunAt = transition.nextRunAt;

  await campaign.save();
  return {
    campaign,
    stepNumber: targetStepNumber,
    summary,
    remainingForStep: transition.remainingCount,
    waitingForDailyLimit: transition.waitingForDailyLimit,
  };
}

export async function processDueCampaigns() {
  const now = new Date();
  const due = await Campaign.find({
    status: { $in: ['scheduled', 'active'] },
    $or: [
      { nextRunAt: { $lte: now } },
      { status: 'scheduled', nextRunAt: null, scheduledAt: { $lte: now } },
    ],
  }).select('_id name currentStep');

  const results = [];
  for (const camp of due) {
    try {
      const outcome = await executeCampaignStep(camp._id, camp.currentStep || 1);
      results.push({
        id: String(camp._id),
        name: camp.name,
        ok: true,
        sent: outcome.summary.sent,
        remainingForStep: outcome.remainingForStep,
      });
    } catch (error) {
      results.push({ id: String(camp._id), name: camp.name, ok: false, error: error.message });
    }
  }
  return results;
}
