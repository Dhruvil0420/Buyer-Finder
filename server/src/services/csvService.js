import { parse } from 'csv-parse/sync';
import Lead, { EMAIL_STATUSES } from '../models/Lead.js';
import ApiError from '../utils/ApiError.js';

const MAX_REPORTED_ERRORS = 50;
const VALID_EMAIL_STATUSES = new Set(EMAIL_STATUSES);

const HEADER_ALIASES = {
  name: ['name', 'full name', 'fullname', 'contact name', 'contact', 'lead name'],
  company: ['company', 'company name', 'business', 'business name', 'organization', 'org'],
  email: ['email', 'email address', 'e-mail', 'contact email'],
  phone: ['phone', 'phone number', 'telephone', 'tel', 'mobile'],
  website: ['website', 'web', 'url', 'site', 'domain'],
  city: ['city', 'town'],
  state: ['state', 'province', 'region', 'state/province'],
  country: ['country', 'nation'],
  source: ['source', 'lead source'],
  type: ['type', 'lead type', 'category'],
  emailStatus: ['emailstatus', 'email status', 'email_status', 'email verification'],
};

function normalizeHeader(header) {
  return String(header || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function buildRowMap(rawRow) {
  const normalized = {};
  for (const [key, value] of Object.entries(rawRow)) {
    normalized[normalizeHeader(key)] = value == null ? '' : String(value).trim();
  }
  return normalized;
}

function getFieldValue(rowMap, field) {
  const aliases = HEADER_ALIASES[field] || [field];
  for (const alias of aliases) {
    if (alias in rowMap && rowMap[alias] !== '') {
      return rowMap[alias];
    }
  }
  return '';
}

function normalizeWebsiteForDedup(url) {
  if (!url) return '';
  return url.trim().toLowerCase().replace(/\/+$/, '');
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeEmailStatus(raw, email) {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned && VALID_EMAIL_STATUSES.has(cleaned)) {
    return cleaned;
  }
  return email ? 'unknown' : 'missing';
}

export function parseCsvBuffer(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, 'Uploaded CSV file is empty');
  }

  let records;
  try {
    records = parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
    });
  } catch (error) {
    throw new ApiError(400, `Failed to parse CSV: ${error.message}`);
  }

  return records;
}

export function mapCsvRowToLead(rawRow) {
  const rowMap = buildRowMap(rawRow);
  const name = getFieldValue(rowMap, 'name');
  const company = getFieldValue(rowMap, 'company');
  const email = getFieldValue(rowMap, 'email').toLowerCase();
  const phone = getFieldValue(rowMap, 'phone');
  const website = getFieldValue(rowMap, 'website');
  const city = getFieldValue(rowMap, 'city');
  const state = getFieldValue(rowMap, 'state');
  const country = getFieldValue(rowMap, 'country');
  const source = (getFieldValue(rowMap, 'source') || 'csv').toLowerCase();
  const type = (getFieldValue(rowMap, 'type') || 'buyer').toLowerCase();
  const rawEmailStatus = getFieldValue(rowMap, 'emailStatus');
  const emailStatus = normalizeEmailStatus(rawEmailStatus, email);

  return {
    name: name || company,
    company: company || name,
    email,
    phone,
    website,
    city,
    state,
    country,
    source,
    type,
    emailStatus,
    _rawEmailStatus: rawEmailStatus,
  };
}

export async function importLeadsFromCsv(buffer) {
  const records = parseCsvBuffer(buffer);
  if (records.length === 0) {
    throw new ApiError(400, 'CSV contains no data rows');
  }

  let added = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];
  const seenKeys = new Set();

  const recordError = (rowNumber, message) => {
    failed += 1;
    if (errors.length < MAX_REPORTED_ERRORS) {
      errors.push({ row: rowNumber, message });
    }
  };

  for (let i = 0; i < records.length; i += 1) {
    const rowNumber = i + 2; // 1-indexed including header row
    const mapped = mapCsvRowToLead(records[i]);

    if (!mapped.name || !mapped.company) {
      recordError(rowNumber, 'Missing required name or company');
      continue;
    }

    if (mapped.email && !/^\S+@\S+\.\S+$/.test(mapped.email)) {
      recordError(rowNumber, `Invalid email address: ${mapped.email}`);
      continue;
    }

    if (
      mapped._rawEmailStatus &&
      !VALID_EMAIL_STATUSES.has(mapped._rawEmailStatus.trim().toLowerCase())
    ) {
      recordError(
        rowNumber,
        `Invalid emailStatus "${mapped._rawEmailStatus}" (allowed: ${EMAIL_STATUSES.join(', ')})`
      );
      continue;
    }

    const normalizedWebsite = normalizeWebsiteForDedup(mapped.website);
    const dedupKey = mapped.email
      ? `email:${mapped.email}`
      : normalizedWebsite
        ? `web:${normalizedWebsite}`
        : `co:${mapped.company.toLowerCase()}|${mapped.city.toLowerCase()}`;

    if (seenKeys.has(dedupKey)) {
      skipped += 1;
      continue;
    }
    seenKeys.add(dedupKey);

    try {
      const dupConditions = [];
      if (mapped.email) {
        dupConditions.push({ email: mapped.email });
      }
      if (mapped.website) {
        dupConditions.push({
          website: new RegExp(`^${escapeRegex(normalizedWebsite)}/?$`, 'i'),
        });
      }
      if (!mapped.email && !mapped.website) {
        dupConditions.push({
          company: new RegExp(`^${escapeRegex(mapped.company)}$`, 'i'),
          city: new RegExp(`^${escapeRegex(mapped.city)}$`, 'i'),
        });
      }

      const existing = dupConditions.length
        ? await Lead.exists({ $or: dupConditions })
        : null;

      if (existing) {
        skipped += 1;
        continue;
      }

      const { _rawEmailStatus, ...leadData } = mapped;
      await Lead.create(leadData);
      added += 1;
    } catch (error) {
      recordError(rowNumber, error.message || 'Failed to save lead');
    }
  }

  return {
    totalRows: records.length,
    added,
    skipped,
    failed,
    errors,
  };
}
