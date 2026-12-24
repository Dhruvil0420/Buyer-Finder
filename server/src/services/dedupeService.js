import Lead from '../models/Lead.js';
import { normalizeDomain, normalizeEmail, normalizePhone } from './validationService.js';

export function extractLeadDedupeKeys(lead = {}) {
  return {
    email: normalizeEmail(lead.email),
    domain: normalizeDomain(lead.website),
    phone: normalizePhone(lead.phone),
  };
}

export function createDedupeChecker(existingLeads = []) {
  const emails = new Set();
  const domains = new Set();
  const phones = new Set();

  function register(lead) {
    const keys = extractLeadDedupeKeys(lead);
    // Empty values are ignored so blank fields never collide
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
