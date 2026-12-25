import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Lead from '../models/Lead.js';
import {
  buildPlacesQuery,
  resolveDiscoveryProvider,
  searchPlaces,
} from '../services/placesService.js';
import { enrichPlacesWithEmails } from '../services/scraperService.js';
import { loadDedupeChecker } from '../services/dedupeService.js';
import { validateEmail } from '../services/validationService.js';

export const searchBuyers = asyncHandler(async (req, res) => {
  const { keyword = '', city = '', state = '', country = '', maxResults = 12 } = req.body || {};

  const query = buildPlacesQuery({ keyword, city, state, country });
  if (!query) {
    throw new ApiError(400, 'Please provide a search keyword or location');
  }

  const provider = resolveDiscoveryProvider();
  const places = await searchPlaces({
    keyword,
    city,
    state,
    country,
    maxResults,
  });

  const enriched = await enrichPlacesWithEmails(places, { concurrency: 4 });
  const results = enriched.map((item) => {
    const hint = item.emailHint ? String(item.emailHint).trim().toLowerCase() : '';
    const mergedEmails = Array.from(
      new Set([hint, ...(Array.isArray(item.emails) ? item.emails : [])].filter(Boolean))
    );
    const { emailHint, ...rest } = item;
    if (mergedEmails.length > 0 && !rest.email) {
      return {
        ...rest,
        email: mergedEmails[0],
        emails: mergedEmails,
        emailStatus: 'unknown',
        scrapeStatus: 'email_found',
      };
    }
    return { ...rest, emails: mergedEmails };
  });

  res.json({
    success: true,
    provider,
    query,
    count: results.length,
    withEmailCount: results.filter((item) => Boolean(item.email)).length,
    data: results,
  });
});

export const saveDiscoveredLeads = asyncHandler(async (req, res) => {
  const incoming = req.body?.leads;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    throw new ApiError(400, 'Please select at least one lead to save');
  }

  const dedupe = await loadDedupeChecker(Lead);
  const mxCache = new Map();
  const savedIds = [];
  const outcomes = [];
  const skippedByReason = { email: 0, domain: 0, phone: 0, invalid: 0 };
  const emailStatusCounts = { valid: 0, invalid: 0, unknown: 0, missing: 0 };
  let skippedCount = 0;

  for (const item of incoming) {
    const name = String(item?.name || item?.company || '').trim();
    const company = String(item?.company || item?.name || '').trim();
    const clientKey = item?.clientKey || item?.placeId || company;

    if (!name || !company) {
      skippedCount += 1;
      skippedByReason.invalid += 1;
      outcomes.push({ clientKey, status: 'skipped', matchedBy: 'invalid' });
      continue;
    }

    const emailCheck = await validateEmail(item?.email || '', { mxCache });
    const website = String(item?.website || '').trim();
    const phone = String(item?.phone || '').trim();

    const dup = dedupe.checkDuplicate({
      email: emailCheck.email,
      website,
      phone,
    });

    if (dup.isDuplicate) {
      skippedCount += 1;
      skippedByReason[dup.matchedBy] = (skippedByReason[dup.matchedBy] || 0) + 1;
      outcomes.push({
        clientKey,
        status: 'skipped',
        matchedBy: dup.matchedBy,
        email: emailCheck.email,
        emailStatus: emailCheck.emailStatus,
      });
      continue;
    }

    const created = await Lead.create({
      name,
      company,
      email: emailCheck.email,
      phone,
      website,
      city: String(item?.city || '').trim(),
      state: String(item?.state || '').trim(),
      country: String(item?.country || '').trim(),
      source: String(item?.source || 'google_places').trim().toLowerCase(),
      type: String(item?.type || 'buyer').trim().toLowerCase(),
      emailStatus: emailCheck.emailStatus,
    });

    dedupe.register(created);
    savedIds.push(created._id);
    emailStatusCounts[emailCheck.emailStatus] =
      (emailStatusCounts[emailCheck.emailStatus] || 0) + 1;
    outcomes.push({
      clientKey,
      status: 'saved',
      email: emailCheck.email,
      emailStatus: emailCheck.emailStatus,
      reason: emailCheck.reason,
    });
  }

  res.status(201).json({
    success: true,
    message: `Saved ${savedIds.length} lead(s)${skippedCount ? `, skipped ${skippedCount} duplicate(s)` : ''}`,
    data: {
      savedCount: savedIds.length,
      skippedCount,
      skippedByReason,
      emailStatusCounts,
      savedIds,
      outcomes,
    },
  });
});
