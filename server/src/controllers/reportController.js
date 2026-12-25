import asyncHandler from '../middleware/asyncHandler.js';
import Lead from '../models/Lead.js';
import EmailLog from '../models/EmailLog.js';
import { getDailySentCount, getMailConfig, getStartOfUtcDay } from '../services/mailService.js';

function toSortedList(rows = [], fallbackLabel = 'unspecified') {
  return rows
    .map((row) => ({
      label: row._id && String(row._id).trim() ? String(row._id).trim() : fallbackLabel,
      count: row.count || 0,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function buildLastSevenDays(dailyRows = [], todayStart) {
  const map = new Map();
  for (const row of dailyRows) {
    const key = `${row._id.date}|${row._id.status}`;
    map.set(key, row.count || 0);
  }

  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dateObj = new Date(todayStart.getTime() - offset * 86400000);
    const iso = dateObj.toISOString().slice(0, 10);
    days.push({
      date: iso,
      sent: map.get(`${iso}|sent`) || 0,
      skipped: map.get(`${iso}|skipped`) || 0,
      failed: map.get(`${iso}|failed`) || 0,
    });
  }
  return days;
}

export function computeSummaryPayload({
  leadCounts,
  emailStatusRows,
  typeRows,
  classificationRows = [],
  sourceRows,
  countryRows,
  emailStatusLogRows,
  dailyRows,
  sentToday,
  dailyLimit,
  todayStart,
}) {
  const byEmailStatus = {
    valid: 0,
    invalid: 0,
    unknown: 0,
    'catch-all': 0,
    pending: 0,
    missing: 0,
  };
  for (const row of emailStatusRows) {
    if (row._id in byEmailStatus) {
      byEmailStatus[row._id] = row.count;
    }
  }

  const emails = { total: 0, sent: 0, skipped: 0, failed: 0 };
  for (const row of emailStatusLogRows) {
    if (row._id in emails) emails[row._id] = row.count;
    emails.total += row.count;
  }

  const attempted = emails.sent + emails.failed;
  const deliveryRate = attempted > 0 ? Math.round((emails.sent / attempted) * 1000) / 10 : 0;

  return {
    generatedAt: new Date().toISOString(),
    leads: {
      total: leadCounts.total || 0,
      withEmail: leadCounts.withEmail || 0,
      eligible: leadCounts.eligible || 0,
      contacted: leadCounts.contacted || 0,
      unsubscribed: leadCounts.unsubscribed || 0,
      byEmailStatus,
      byType: toSortedList(typeRows, 'unspecified'),
      byClassification: toSortedList(classificationRows, 'unclassified'),
      bySource: toSortedList(sourceRows, 'unspecified'),
      topCountries: toSortedList(countryRows, 'unknown').slice(0, 10),
    },
    emails: {
      ...emails,
      deliveryRate,
      sentToday,
      dailyLimit,
      remainingToday: Math.max(0, dailyLimit - sentToday),
      dailySends: buildLastSevenDays(dailyRows, todayStart),
    },
  };
}

export const getReportSummary = asyncHandler(async (_req, res) => {
  const config = getMailConfig();
  const todayStart = getStartOfUtcDay();
  const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86400000);

  const [
    totalLeads,
    withEmailLeads,
    eligibleLeads,
    contactedLeads,
    unsubscribedLeads,
    emailStatusRows,
    typeRows,
    classificationRows,
    sourceRows,
    countryRows,
    emailStatusLogRows,
    dailyRows,
    sentToday,
  ] = await Promise.all([
    Lead.countDocuments(),
    Lead.countDocuments({ email: { $ne: '' } }),
    Lead.countDocuments({
      email: { $ne: '' },
      emailStatus: 'valid',
      contacted: { $ne: true },
      unsubscribed: { $ne: true },
    }),
    Lead.countDocuments({ contacted: true }),
    Lead.countDocuments({ unsubscribed: true }),
    Lead.aggregate([{ $group: { _id: '$emailStatus', count: { $sum: 1 } } }]),
    Lead.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
    Lead.aggregate([{ $group: { _id: '$classification', count: { $sum: 1 } } }]),
    Lead.aggregate([{ $group: { _id: '$source', count: { $sum: 1 } } }]),
    Lead.aggregate([
      { $match: { country: { $ne: '' } } },
      { $group: { _id: '$country', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    EmailLog.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    EmailLog.aggregate([
      { $match: { sentAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$sentAt' } },
            status: '$status',
          },
          count: { $sum: 1 },
        },
      },
    ]),
    getDailySentCount(EmailLog),
  ]);

  const data = computeSummaryPayload({
    leadCounts: {
      total: totalLeads,
      withEmail: withEmailLeads,
      eligible: eligibleLeads,
      contacted: contactedLeads,
      unsubscribed: unsubscribedLeads,
    },
    emailStatusRows,
    typeRows,
    classificationRows,
    sourceRows,
    countryRows,
    emailStatusLogRows,
    dailyRows,
    sentToday,
    dailyLimit: config.dailyLimit,
    todayStart,
  });

  res.json({ success: true, data });
});
