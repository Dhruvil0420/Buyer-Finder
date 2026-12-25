import Lead from '../models/Lead.js';
import { normalizeDomain, normalizeEmail, normalizePhone } from './validationService.js';

// Shared social, link-in-bio, maps, and directory domains where distinct businesses collide
const IGNORED_DEDUPE_DOMAINS = [
  'facebook.com',
  'fb.com',
  'fb.me',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'tiktok.com',
  'youtube.com',
  'youtu.be',
  'pinterest.com',
  'snapchat.com',
  'threads.net',
  'tumblr.com',
  'reddit.com',
  'whatsapp.com',
  'wa.me',
  't.me',
  'linktr.ee',
  'bio.link',
  'beacons.ai',
  'yelp.com',
  'tripadvisor.com',
  'google.com',
  'goo.gl',
  'g.page',
  'openstreetmap.org',
  'etsy.com',
  'amazon.com',
  'ebay.com',
];

export function isIgnoredDedupeDomain(domain) {
  if (!domain) return true;
  const clean = domain.toLowerCase();
  return IGNORED_DEDUPE_DOMAINS.some(
    (blocked) => clean === blocked || clean.endsWith(`.${blocked}`)
  );
}

export function extractLeadDedupeKeys(lead = {}) {
  const rawDomain = normalizeDomain(lead.website);
  return {
    email: normalizeEmail(lead.email),
    domain: isIgnoredDedupeDomain(rawDomain) ? '' : rawDomain,
    phone: normalizePhone(lead.phone),
  };
}

export function createDedupeChecker(existingLeads = []) {
  const emails = new Set();
  const domains = new Set();
  const phones = new Set();

  function register(lead) {
    const keys = extractLeadDedupeKeys(lead);
    // Empty values and shared social/directory domains are ignored so unrelated businesses never collide
    if (keys.email) emails.add(keys.email);
    if (keys.domain) domains.add(keys.domain);
    if (keys.phone) phones.add(keys.phone);
  }

  function checkDuplicate(lead) {
    const keys = extractLeadDedupeKeys(lead);

    if (keys.email && emails.has(keys.email)) {
      return { isDuplicate: true, matchedBy: 'email', value: keys.email };
    }
    if (keys.domain && domains.has(keys.domain)) {
      return { isDuplicate: true, matchedBy: 'domain', value: keys.domain };
    }
    if (keys.phone && phones.has(keys.phone)) {
      return { isDuplicate: true, matchedBy: 'phone', value: keys.phone };
    }

    return { isDuplicate: false, matchedBy: null, value: null };
  }

  for (const existing of existingLeads) {
    register(existing);
  }

  return {
    checkDuplicate,
    register,
    size: () => ({
      emails: emails.size,
      domains: domains.size,
      phones: phones.size,
    }),
  };
}

export async function loadDedupeChecker(LeadModel = Lead) {
  const existing = await LeadModel.find({}, { email: 1, website: 1, phone: 1 }).lean();
  return createDedupeChecker(existing);
}

export { IGNORED_DEDUPE_DOMAINS };
