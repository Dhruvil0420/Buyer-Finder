import nodemailer from 'nodemailer';
import ApiError from '../utils/ApiError.js';
import EmailLog from '../models/EmailLog.js';
import Lead from '../models/Lead.js';

const DEFAULT_DAILY_LIMIT = 50;
const DEFAULT_SEND_DELAY_MS = 2500;
const DEFAULT_UNSUBSCRIBE_TEXT =
  'If you prefer not to receive future emails from us, reply with "unsubscribe" and we will remove you immediately.';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isPlaceholderValue(value) {
  return /your_16_char|your_address|app_password|your_.*_here|placeholder|changeme/i.test(
    String(value || '').trim()
  );
}

export function getMailConfig() {
  const rawUser = (process.env.GMAIL_USER || '').trim();
  const rawPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const user = isPlaceholderValue(rawUser) ? '' : rawUser;
  const pass = isPlaceholderValue(rawPass) ? '' : rawPass;
  const fromName = (process.env.EMAIL_FROM_NAME || 'Buyer Outreach').trim();
  const dailyLimit = Math.max(
    1,
    Number.parseInt(process.env.EMAIL_DAILY_LIMIT, 10) || DEFAULT_DAILY_LIMIT
  );
  const parsedDelay = Number.parseInt(process.env.EMAIL_SEND_DELAY_MS, 10);
  const delayMs =
    Number.isNaN(parsedDelay) || parsedDelay < 0 ? DEFAULT_SEND_DELAY_MS : parsedDelay;
  const unsubscribeText =
    (process.env.UNSUBSCRIBE_TEXT || '').trim() || DEFAULT_UNSUBSCRIBE_TEXT;

  return { user, pass, fromName, dailyLimit, delayMs, unsubscribeText };
}

export function renderTemplate(template, lead = {}) {
  const name = String(lead.name || '').trim() || 'there';
  const company = String(lead.company || '').trim() || 'your company';

  return String(template || '')
    .replace(/\{\{\s*name\s*\}\}/gi, name)
    .replace(/\{\{\s*company\s*\}\}/gi, company);
}

export function buildEmailBodies(renderedMessage, unsubscribeText = DEFAULT_UNSUBSCRIBE_TEXT) {
  const cleanMessage = String(renderedMessage || '').trim();
  const text = `${cleanMessage}\n\n---\n${unsubscribeText}`;
  const htmlBody = escapeHtml(cleanMessage).replace(/\r?\n/g, '<br />');
  const htmlFooter = escapeHtml(unsubscribeText);
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6; font-size: 15px;">
      <p style="margin: 0 0 24px 0;">${htmlBody}</p>
      <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 12px 0;" />
      <p style="margin: 0; font-size: 12px; color: #64748b;">${htmlFooter}</p>
    </div>
  `.trim();

  return { text, html };
}

export function getStartOfUtcDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export async function getDailySentCount(EmailLogModel = EmailLog) {
  const startOfDay = getStartOfUtcDay();
  return EmailLogModel.countDocuments({
    status: 'sent',
    sentAt: { $gte: startOfDay },
  });
}

export function getLeadIneligibilityReason(lead) {
  if (!lead) return 'Lead not found';
  if (!lead.email || !String(lead.email).trim()) return 'No email address';
  if (lead.emailStatus !== 'valid') {
    return `Email status is "${lead.emailStatus || 'unknown'}" (only valid emails allowed)`;
  }
  if (lead.contacted) return 'Already contacted';
  if (lead.unsubscribed) return 'Unsubscribed';
  return null;
}

export function createGmailTransporter({ user, pass }) {
  if (!user || !pass) {
    throw new ApiError(
      500,
      'Gmail SMTP credentials are not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.'
    );
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });
}

export async function sendOutreachBatch({
  leads,
  subject,
  message,
  attachment = null,
  transporter = null,
  EmailLogModel = EmailLog,
  LeadModel = Lead,
  dailyLimit = null,
  delayMs = null,
  unsubscribeText = null,
  sleepFn = sleep,
}) {
  const config = getMailConfig();
  const effectiveDailyLimit = dailyLimit ?? config.dailyLimit;
  const effectiveDelayMs = delayMs ?? config.delayMs;
  const effectiveUnsubscribe = unsubscribeText ?? config.unsubscribeText;

  const activeTransporter =
    transporter || createGmailTransporter({ user: config.user, pass: config.pass });
  const fromHeader = config.user
    ? config.fromName
      ? `"${config.fromName.replace(/"/g, '')}" <${config.user}>`
      : config.user
    : `"${config.fromName.replace(/"/g, '')}" <noreply@localhost>`;

  const sentTodayBefore = await getDailySentCount(EmailLogModel);
  let remainingQuota = Math.max(0, effectiveDailyLimit - sentTodayBefore);

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let hitDailyLimit = false;
  const results = [];
  const attachmentName = attachment?.originalname || '';
  let attemptedSendCount = 0;

  for (const lead of leads) {
    const renderedSubject = renderTemplate(subject, lead).trim();
    const renderedMessage = renderTemplate(message, lead);
    const { text, html } = buildEmailBodies(renderedMessage, effectiveUnsubscribe);

    const ineligibleReason = getLeadIneligibilityReason(lead);
    if (ineligibleReason) {
      skipped += 1;
      await EmailLogModel.create({
        lead: lead._id,
        to: lead.email || '',
        subject: renderedSubject,
        body: text,
        attachmentName,
        status: 'skipped',
        reason: ineligibleReason,
        sentAt: new Date(),
      });
      results.push({
        leadId: String(lead._id),
        name: lead.name,
        email: lead.email || '',
        status: 'skipped',
        skipCode: 'ineligible',
        reason: ineligibleReason,
      });
      continue;
    }

    if (remainingQuota <= 0) {
      const reason = `Daily sending limit reached (${effectiveDailyLimit}/day)`;
      skipped += 1;
      hitDailyLimit = true;
      await EmailLogModel.create({
        lead: lead._id,
        to: lead.email,
        subject: renderedSubject,
        body: text,
        attachmentName,
        status: 'skipped',
        reason,
        sentAt: new Date(),
      });
      results.push({
        leadId: String(lead._id),
        name: lead.name,
        email: lead.email,
        status: 'skipped',
        skipCode: 'daily_limit',
        reason,
      });
      continue;
    }

    if (attemptedSendCount > 0 && effectiveDelayMs > 0) {
      await sleepFn(effectiveDelayMs);
    }
    attemptedSendCount += 1;

    const mailOptions = {
      from: fromHeader,
      to: lead.email,
      subject: renderedSubject,
      text,
      html,
      headers: {
        'List-Unsubscribe': config.user ? `<mailto:${config.user}?subject=unsubscribe>` : '',
      },
    };

    if (!mailOptions.headers['List-Unsubscribe']) {
      delete mailOptions.headers;
    }

    if (attachment && attachment.buffer) {
      mailOptions.attachments = [
        {
          filename: attachment.originalname || 'attachment.pdf',
          content: attachment.buffer,
          contentType: 'application/pdf',
        },
      ];
    }

    try {
      const info = await activeTransporter.sendMail(mailOptions);
      const now = new Date();

      await EmailLogModel.create({
        lead: lead._id,
        to: lead.email,
        subject: renderedSubject,
        body: text,
        attachmentName,
        status: 'sent',
        messageId: info?.messageId || '',
        sentAt: now,
      });

      await LeadModel.updateOne(
        { _id: lead._id },
        { $set: { contacted: true, contactedAt: now } }
      );

      sent += 1;
      remainingQuota -= 1;
      results.push({
        leadId: String(lead._id),
        name: lead.name,
        email: lead.email,
        status: 'sent',
        messageId: info?.messageId || '',
      });
    } catch (error) {
      failed += 1;
      await EmailLogModel.create({
        lead: lead._id,
        to: lead.email,
        subject: renderedSubject,
        body: text,
        attachmentName,
        status: 'failed',
        error: error.message || 'SMTP send failed',
        sentAt: new Date(),
      });
      results.push({
        leadId: String(lead._id),
        name: lead.name,
        email: lead.email,
        status: 'failed',
        reason: error.message || 'SMTP send failed',
      });
    }
  }

  return {
    dailyLimit: effectiveDailyLimit,
    delayMs: effectiveDelayMs,
    sentTodayBefore,
    sentTodayAfter: sentTodayBefore + sent,
    remainingToday: remainingQuota,
    sent,
    skipped,
    failed,
    hitDailyLimit,
    results,
  };
}
