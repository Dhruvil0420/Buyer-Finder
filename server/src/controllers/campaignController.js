import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Campaign from '../models/Campaign.js';
import {
  countAudienceLeads,
  deleteCampaignAttachmentFile,
  executeCampaignStep,
  loadCampaignAttachment,
  normalizeSteps,
  processDueCampaigns,
} from '../services/campaignService.js';

export const getCampaigns = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {};
  if (status && status !== 'all') {
    filter.status = String(status).trim().toLowerCase();
  }

  const campaigns = await Campaign.find(filter).sort({ createdAt: -1 }).lean();
  const counts = { total: 0, draft: 0, scheduled: 0, active: 0, paused: 0, completed: 0 };
  const allCampaigns =
    status && status !== 'all' ? await Campaign.find({}, { status: 1 }).lean() : campaigns;

  for (const camp of allCampaigns) {
    if (camp.status in counts) counts[camp.status] += 1;
    counts.total += 1;
  }

  res.json({ success: true, count: campaigns.length, counts, data: campaigns });
});

export const getCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findById(req.params.id).lean();
  if (!campaign) throw new ApiError(404, 'Campaign not found');
  res.json({ success: true, data: campaign });
});

export const previewAudience = asyncHandler(async (req, res) => {
  const counts = await countAudienceLeads(
    req.body?.targetFilter || {},
    req.body?.recipientIds || []
  );
  res.json({ success: true, data: counts });
});

export const createCampaign = asyncHandler(async (req, res) => {
  const steps = normalizeSteps(req.body?.steps);
  if (steps.length === 0) {
    throw new ApiError(400, 'Please add at least one sequence step with subject and body');
  }

  const targetFilter = req.body?.targetFilter || {};
  const recipientIds = Array.isArray(req.body?.recipientIds) ? req.body.recipientIds : [];
  const audience = await countAudienceLeads(targetFilter, recipientIds);

  let scheduledAt = null;
  let nextRunAt = null;
  let status = req.body?.status || 'draft';

  if (req.body?.scheduledAt) {
    const parsedDate = new Date(req.body.scheduledAt);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new ApiError(400, 'Invalid scheduledAt date');
    }
    scheduledAt = parsedDate;
    nextRunAt = parsedDate;
    if (status === 'draft') status = 'scheduled';
  }

  const campaign = await Campaign.create({
    name: req.body?.name,
    description: req.body?.description || '',
    status,
    steps,
    currentStep: 1,
    targetFilter,
    recipientIds,
    scheduledAt,
    nextRunAt,
    stats: {
      totalRecipients: audience.total,
      sent: 0,
      skipped: 0,
      failed: 0,
    },
  });

  res.status(201).json({ success: true, data: campaign });
});

export const updateCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) throw new ApiError(404, 'Campaign not found');

  if (req.body?.name !== undefined) campaign.name = req.body.name;
  if (req.body?.description !== undefined) campaign.description = req.body.description;
  if (req.body?.status !== undefined) campaign.status = req.body.status;
  if (req.body?.targetFilter !== undefined) campaign.targetFilter = req.body.targetFilter;
  if (req.body?.recipientIds !== undefined) campaign.recipientIds = req.body.recipientIds;

  if (req.body?.steps !== undefined) {
    const steps = normalizeSteps(req.body.steps, campaign.steps);
    if (steps.length === 0) {
      throw new ApiError(400, 'Campaign must contain at least one valid sequence step');
    }
    campaign.steps = steps;
  }

  if (req.body?.scheduledAt !== undefined) {
    if (!req.body.scheduledAt) {
      campaign.scheduledAt = null;
      if (campaign.status === 'scheduled') campaign.nextRunAt = null;
    } else {
      const parsed = new Date(req.body.scheduledAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new ApiError(400, 'Invalid scheduledAt date');
      }
      campaign.scheduledAt = parsed;
      campaign.nextRunAt = parsed;
    }
  }

  const audience = await countAudienceLeads(campaign.targetFilter, campaign.recipientIds);
  campaign.stats.totalRecipients = audience.total;

  await campaign.save();
  res.json({ success: true, data: campaign });
});

export const uploadCampaignAttachment = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please attach a PDF file using the "attachment" field');
  }

  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) throw new ApiError(404, 'Campaign not found');

  if (campaign.attachment?.filename) {
    await deleteCampaignAttachmentFile(campaign.attachment);
  }

  campaign.attachment = {
    filename: '',
    originalname: req.file.originalname || 'presentation.pdf',
    contentType: 'application/pdf',
    size: req.file.size || req.file.buffer.length,
    data: req.file.buffer,
    uploadedAt: new Date(),
  };
  await campaign.save();

  // Strip binary buffer from JSON response
  const safeCampaign = campaign.toObject();
  if (safeCampaign.attachment) delete safeCampaign.attachment.data;

  res.json({
    success: true,
    message: `Attached "${safeCampaign.attachment.originalname}"`,
    data: safeCampaign,
  });
});

export const downloadCampaignAttachment = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findById(req.params.id).select('+attachment.data').lean();
  if (!campaign || !campaign.attachment) {
    throw new ApiError(404, 'Campaign PDF attachment not found');
  }

  const loaded = await loadCampaignAttachment(campaign.attachment);
  if (!loaded?.buffer) {
    throw new ApiError(404, 'Stored PDF file is missing');
  }

  res.setHeader('Content-Type', loaded.contentType || 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${loaded.originalname.replace(/"/g, '')}"`
  );
  res.send(loaded.buffer);
});

export const runDueCampaigns = asyncHandler(async (_req, res) => {
  const outcomes = await processDueCampaigns();
  res.json({
    success: true,
    count: outcomes.length,
    data: outcomes,
  });
});

export const removeCampaignAttachment = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) throw new ApiError(404, 'Campaign not found');

  if (campaign.attachment) {
    await deleteCampaignAttachmentFile(campaign.attachment);
    campaign.attachment = null;
    await campaign.save();
  }

  res.json({ success: true, message: 'Attachment removed', data: campaign });
});

export const scheduleCampaign = asyncHandler(async (req, res) => {
  const { scheduledAt } = req.body || {};
  if (!scheduledAt) {
    throw new ApiError(400, 'scheduledAt date/time is required');
  }
  const parsed = new Date(scheduledAt);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, 'Invalid scheduledAt date');
  }

  const campaign = await Campaign.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        status: 'scheduled',
        scheduledAt: parsed,
        nextRunAt: parsed,
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!campaign) throw new ApiError(404, 'Campaign not found');
  res.json({ success: true, message: 'Campaign scheduled', data: campaign });
});

export const pauseCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findByIdAndUpdate(
    req.params.id,
    { $set: { status: 'paused' } },
    { new: true }
  ).lean();

  if (!campaign) throw new ApiError(404, 'Campaign not found');
  res.json({ success: true, message: 'Campaign paused', data: campaign });
});

export const resumeCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign) throw new ApiError(404, 'Campaign not found');

  campaign.status = campaign.nextRunAt ? 'scheduled' : 'active';
  await campaign.save();
  res.json({ success: true, message: 'Campaign resumed', data: campaign });
});

export const runCampaignNow = asyncHandler(async (req, res) => {
  const stepNumber = req.body?.stepNumber ? Number.parseInt(req.body.stepNumber, 10) : null;
  const outcome = await executeCampaignStep(req.params.id, stepNumber);

  const suffix = outcome.waitingForDailyLimit
    ? ` — daily limit reached; ${outcome.remainingForStep} lead(s) queued for tomorrow on Step ${outcome.campaign.currentStep}`
    : outcome.remainingForStep > 0
      ? ` — ${outcome.remainingForStep} lead(s) remaining on Step ${outcome.campaign.currentStep}`
      : '';

  res.json({
    success: true,
    message: `Step ${outcome.stepNumber} executed: ${outcome.summary.sent} sent, ${outcome.summary.skipped} skipped, ${outcome.summary.failed} failed${suffix}`,
    data: outcome,
  });
});

export const deleteCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findByIdAndDelete(req.params.id).lean();
  if (!campaign) throw new ApiError(404, 'Campaign not found');
  if (campaign.attachment) {
    await deleteCampaignAttachmentFile(campaign.attachment);
  }
  res.json({ success: true, message: 'Campaign deleted' });
});
