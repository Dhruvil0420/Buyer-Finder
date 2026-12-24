import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import ApiError from '../utils/ApiError.js';
import { sendOutreachBatch } from './mailService.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

export function normalizeSteps(steps = []) {
  if (!Array.isArray(steps)) return [];
  return steps
    .map((step, index) => ({
      stepNumber: index + 1,
      delayDays: Math.max(0, Number.parseInt(step?.delayDays, 10) || 0),
      subject: String(step?.subject || '').trim(),
      body: String(step?.body || '').trim(),
      templateId: step?.templateId || null,
      sentCount: Math.max(0, Number.parseInt(step?.sentCount, 10) || 0),
      lastSentAt: step?.lastSentAt || null,
    }))
    .filter((step) => step.subject && step.body);
}

export async function executeCampaignStep(campaignId, stepNumber = null, options = {}) {
  const campaign = await Campaign.findById(campaignId);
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
  const leads = await Lead.find(filter).lean();

  if (leads.length === 0) {
    throw new ApiError(400, 'No leads match this campaign target audience');
  }

  // Note: for follow-up steps (stepNumber > 1), allow already-contacted valid subscribed leads
  const preparedLeads =
    targetStepNumber > 1
      ? leads.map((lead) => ({ ...lead, contacted: false }))
      : leads;

  const summary = await sendOutreachBatch({
    leads: preparedLeads,
    subject: step.subject,
    message: step.body,
    ...options,
  });

  const now = new Date();
  campaign.steps[stepIndex].sentCount += summary.sent;
  campaign.steps[stepIndex].lastSentAt = now;
  campaign.lastRunAt = now;
  campaign.stats.totalRecipients = leads.length;
  campaign.stats.sent += summary.sent;
  campaign.stats.skipped += summary.skipped;
  campaign.stats.failed += summary.failed;

  const nextStep = campaign.steps[stepIndex + 1];
  if (nextStep) {
    campaign.currentStep = nextStep.stepNumber;
    campaign.status = 'active';
    campaign.nextRunAt = new Date(now.getTime() + (nextStep.delayDays || 1) * 86400000);
  } else {
    campaign.status = 'completed';
    campaign.nextRunAt = null;
  }

  await campaign.save();
  return { campaign, stepNumber: targetStepNumber, summary };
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
      results.push({ id: String(camp._id), name: camp.name, ok: true, sent: outcome.summary.sent });
    } catch (error) {
      results.push({ id: String(camp._id), name: camp.name, ok: false, error: error.message });
    }
  }
  return results;
}
