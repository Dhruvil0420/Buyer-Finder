import mongoose from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Lead from '../models/Lead.js';
import EmailLog from '../models/EmailLog.js';
import { getDailySentCount, getMailConfig, sendOutreachBatch } from '../services/mailService.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

export const getEmailHistory = asyncHandler(async (req, res) => {
  const { status, search, from, to, page = 1, limit = 15 } = req.query;
  const filter = {};

  if (status && status !== 'all') {
    filter.status = String(status).trim().toLowerCase();
  }

  if (from || to) {
    filter.sentAt = {};
    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) filter.sentAt.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        // Include entire end day when YYYY-MM-DD is supplied
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(to).trim())) {
          toDate.setUTCHours(23, 59, 59, 999);
        }
        filter.sentAt.$lte = toDate;
      }
    }
    if (Object.keys(filter.sentAt).length === 0) {
      delete filter.sentAt;
    }
  }

  if (search && String(search).trim()) {
    const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
    const matchingLeads = await Lead.find(
      { $or: [{ name: regex }, { company: regex }] },
      { _id: 1 }
    ).lean();

    const orClauses = [
      { to: regex },
      { subject: regex },
      { attachmentName: regex },
      { reason: regex },
      { error: regex },
    ];
    if (matchingLeads.length > 0) {
      orClauses.push({ lead: { $in: matchingLeads.map((l) => l._id) } });
    }
    filter.$or = orClauses;
  }

  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 15));
  const skip = (safePage - 1) * safeLimit;

  const summaryFilter = { ...filter };
  delete summaryFilter.status;

  const [logs, total, grouped] = await Promise.all([
    EmailLog.find(filter)
      .populate('lead', 'name company email emailStatus contacted unsubscribed')
      .sort({ sentAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    EmailLog.countDocuments(filter),
    EmailLog.aggregate([
      { $match: summaryFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const summary = { total: 0, sent: 0, skipped: 0, failed: 0 };
  for (const row of grouped) {
    if (row._id in summary) summary[row._id] = row.count;
    summary.total += row.count;
  }

  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  res.json({
    success: true,
    data: logs,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
    summary,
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
