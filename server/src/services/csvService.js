import { parse } from 'csv-parse/sync';
import Lead, { EMAIL_STATUSES } from '../models/Lead.js';
import ApiError from '../utils/ApiError.js';
import { loadDedupeChecker } from './dedupeService.js';
import { normalizeEmail, validateEmail } from './validationService.js';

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

export function parseCsvBuffer(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, 'Uploaded CSV file is empty');
  }

  try {
    return parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      relax_column_count: true,
    });
  } catch (error) {
    throw new ApiError(400, `Failed to parse CSV: ${error.message}`);
  }
}

export function mapCsvRowToLead(rawRow) {
  const rowMap = buildRowMap(rawRow);
  const name = getFieldValue(rowMap, 'name');
  const company = getFieldValue(rowMap, 'company');
  const email = normalizeEmail(getFieldValue(rowMap, 'email'));
  const phone = getFieldValue(rowMap, 'phone');
  const website = getFieldValue(rowMap, 'website');
  const city = getFieldValue(rowMap, 'city');
  const state = getFieldValue(rowMap, 'state');
  const country = getFieldValue(rowMap, 'country');
  const source = (getFieldValue(rowMap, 'source') || 'csv').toLowerCase();
  const type = (getFieldValue(rowMap, 'type') || 'buyer').toLowerCase();
  const rawEmailStatus = getFieldValue(rowMap, 'emailStatus');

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
    _rawEmailStatus: rawEmailStatus,
  };
}

export async function importLeadsFromCsv(
  buffer,
  { LeadModel = Lead, checkMx = true, mxResolver } = {}
) {
  const records = parseCsvBuffer(buffer);
  if (records.length === 0) {
    throw new ApiError(400, 'CSV contains no data rows');
  }

  const dedupe = await loadDedupeChecker(LeadModel);
  const mxCache = new Map();

  let added = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];
  const skippedByReason = { email: 0, domain: 0, phone: 0 };
  const emailStatusCounts = {
    valid: 0,
    invalid: 0,
    unknown: 0,
    'catch-all': 0,
    pending: 0,
    missing: 0,
  };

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

    const explicitStatus = mapped._rawEmailStatus
      ? mapped._rawEmailStatus.trim().toLowerCase()
      : '';

    if (explicitStatus && !VALID_EMAIL_STATUSES.has(explicitStatus)) {
      recordError(
        rowNumber,
        `Invalid emailStatus "${mapped._rawEmailStatus}" (allowed: ${EMAIL_STATUSES.join(', ')})`
      );
      continue;
    }

    const emailCheck = await validateEmail(mapped.email, {
      mxCache,
      checkMx,
      resolver: mxResolver,
    });

    if (emailCheck.email && !emailCheck.formatValid) {
      recordError(rowNumber, emailCheck.reason);
      continue;
    }

    // Check duplicates by non-empty email, website domain, or phone
    const dup = dedupe.checkDuplicate({
      email: emailCheck.email,
      website: mapped.website,
      phone: mapped.phone,
    });

    if (dup.isDuplicate) {
      skipped += 1;
      skippedByReason[dup.matchedBy] = (skippedByReason[dup.matchedBy] || 0) + 1;
      continue;
    }

    let finalEmailStatus = emailCheck.emailStatus;
    if (explicitStatus === 'catch-all' && emailCheck.hasMx !== false && emailCheck.email) {
      finalEmailStatus = 'catch-all';
    }

    try {
      const { _rawEmailStatus, ...leadData } = mapped;
      const saved = await LeadModel.create({
        ...leadData,
        email: emailCheck.email,
        emailStatus: finalEmailStatus,
      });

      dedupe.register(saved || { ...leadData, email: emailCheck.email });
      added += 1;
      emailStatusCounts[finalEmailStatus] = (emailStatusCounts[finalEmailStatus] || 0) + 1;
    } catch (error) {
      recordError(rowNumber, error.message || 'Failed to save lead');
    }
  }

  return {
    totalRows: records.length,
    added,
    skipped,
    failed,
    skippedByReason,
    emailStatusCounts,
    errors,
  };
}
