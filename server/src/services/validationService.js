import dns from 'node:dns/promises';

const DEFAULT_MX_TIMEOUT_MS = 4000;
const EMAIL_FORMAT_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/;
const NO_MX_ERROR_CODES = new Set(['ENOTFOUND', 'ENODATA', 'EBADNAME']);

export function normalizeEmail(rawEmail) {
  if (rawEmail == null || typeof rawEmail !== 'string') return '';
  return rawEmail
    .trim()
    .replace(/^mailto:/i, '')
    .split('?')[0]
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function isValidEmailFormat(email) {
  if (!email || typeof email !== 'string') return false;
  if (email.length > 254) return false;
  if (email.includes('..')) return false;
  return EMAIL_FORMAT_REGEX.test(email);
}

export function normalizeDomain(rawUrl) {
  if (rawUrl == null || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!hostname || !hostname.includes('.')) return '';
    return hostname;
  } catch {
    return '';
  }
}

export function normalizePhone(rawPhone) {
  if (rawPhone == null || typeof rawPhone !== 'string') return '';
  const digits = rawPhone.replace(/\D/g, '');
  // Ignore empty values or short non-phone placeholders
  return digits.length >= 7 ? digits : '';
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('MX lookup timed out');
      err.code = 'ETIMEOUT';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function checkMxRecords(
  domain,
  { cache = new Map(), timeoutMs = DEFAULT_MX_TIMEOUT_MS, resolver = dns.resolveMx } = {}
) {
  const normalized = (domain || '').trim().toLowerCase();
  if (!normalized) {
    return { hasMx: false, status: 'no_domain' };
  }

  if (cache.has(normalized)) {
    return cache.get(normalized);
  }

  let result;
  try {
    const records = await withTimeout(resolver(normalized), timeoutMs);
    const validRecords = Array.isArray(records)
      ? records.filter((r) => r && typeof r.exchange === 'string' && r.exchange.trim() !== '')
      : [];

    result =
      validRecords.length > 0
        ? { hasMx: true, status: 'mx_ok', recordCount: validRecords.length }
        : { hasMx: false, status: 'no_mx', recordCount: 0 };
  } catch (error) {
    if (NO_MX_ERROR_CODES.has(error?.code)) {
      result = { hasMx: false, status: 'no_mx', recordCount: 0 };
    } else {
      result = { hasMx: null, status: 'mx_error', error: error?.code || error?.message };
    }
  }

  cache.set(normalized, result);
  return result;
}

export async function validateEmail(
  rawEmail,
  { mxCache = new Map(), checkMx = true, timeoutMs = DEFAULT_MX_TIMEOUT_MS, resolver } = {}
) {
  const email = normalizeEmail(rawEmail);

  if (!email) {
    return {
      email: '',
      formatValid: false,
      hasMx: null,
      emailStatus: 'missing',
      reason: 'No email provided',
    };
  }

  if (!isValidEmailFormat(email)) {
    return {
      email,
      formatValid: false,
      hasMx: null,
      emailStatus: 'invalid',
      reason: `Invalid email format: ${email}`,
    };
  }

  if (!checkMx) {
    return {
      email,
      formatValid: true,
      hasMx: null,
      emailStatus: 'unknown',
      reason: 'Format valid (MX lookup skipped)',
    };
  }

  const domain = email.split('@')[1];
  const mx = await checkMxRecords(domain, { cache: mxCache, timeoutMs, resolver });

  if (mx.hasMx === true) {
    return {
      email,
      formatValid: true,
      hasMx: true,
      emailStatus: 'valid',
      reason: 'Valid format and MX records found',
    };
  }

  if (mx.hasMx === false) {
    return {
      email,
      formatValid: true,
      hasMx: false,
      emailStatus: 'invalid',
      reason: `No MX records found for ${domain}`,
    };
  }

  return {
    email,
    formatValid: true,
    hasMx: null,
    emailStatus: 'unknown',
    reason: `Could not verify MX records for ${domain}`,
  };
}
