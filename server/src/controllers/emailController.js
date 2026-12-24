import mongoose from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Lead from '../models/Lead.js';
import EmailLog from '../models/EmailLog.js';
import { getDailySentCount, getMailConfig, sendOutreachBatch } from '../services/mailService.js';

function parseRecipientIds(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        throw new ApiError(400, 'recipientIds must be a valid JSON array');
      }
    }
    return trimmed.split(',').map((id) => id.trim()).filter(Boolean);
  }
  return [];
}

export const getQuota = asyncHandler(async (_req, res) => {
  const config = getMailConfig();
  const sentToday = await getDailySentCount(EmailLog);

  res.json({
    success: true,
    data: {
      configured: Boolean(config.user && config.pass),
      dailyLimit: config.dailyLimit,
      delayMs: config.delayMs,
      sentToday,
      remainingToday: Math.max(0, config.dailyLimit - sentToday),
      unsubscribeText: config.unsubscribeText,
    },
  });
});

export const getEmailLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const [logs, sentToday] = await Promise.all([
    EmailLog.find()
      .populate('lead', 'name company email emailStatus contacted unsubscribed')
      .sort({ sentAt: -1 })
      .limit(limit)
      .lean(),
    getDailySentCount(EmailLog),
  ]);

  const config = getMailConfig();

  res.json({
    success: true,
    data: logs,
    quota: {
      dailyLimit: config.dailyLimit,
      sentToday,
      remainingToday: Math.max(0, config.dailyLimit - sentToday),
    },
  });
});

export const sendEmails = asyncHandler(async (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  const message = String(req.body?.message || '').trim();
  const recipientIds = Array.from(new Set(parseRecipientIds(req.body?.recipientIds)));

  if (!subject) {
    throw new ApiError(400, 'Email subject is required');
  }
  if (!message) {
    throw new ApiError(400, 'Email message is required');
  }
  if (recipientIds.length === 0) {
    throw new ApiError(400, 'Please select at least one recipient');
  }

  const invalidIds = recipientIds.filter((id) => !mongoose.Types.ObjectId.isValid(id));
  if (invalidIds.length > 0) {
    throw new ApiError(400, 'One or more recipient IDs are invalid');
  }

  const leads = await Lead.find({ _id: { $in: recipientIds } }).lean();
  if (leads.length === 0) {
    throw new ApiError(404, 'No matching leads found for the selected recipients');
  }

  const summary = await sendOutreachBatch({
    leads,
    subject,
    message,
    attachment: req.file || null,
  });

  res.json({
    success: true,
    message: `Email run complete: ${summary.sent} sent, ${summary.skipped} skipped, ${summary.failed} failed`,
    data: summary,
  });
});
