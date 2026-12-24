import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Lead from '../models/Lead.js';
import { buildPlacesQuery, searchPlaces } from '../services/placesService.js';
import { enrichPlacesWithEmails } from '../services/scraperService.js';

function normalizeWebsiteForDedup(url) {
  if (!url || typeof url !== 'string') return '';
  return url.trim().toLowerCase().replace(/\/+$/, '');
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const searchBuyers = asyncHandler(async (req, res) => {
  const { keyword = '', city = '', state = '', country = '', maxResults = 12 } = req.body || {};

  const query = buildPlacesQuery({ keyword, city, state, country });
  if (!query) {
    throw new ApiError(400, 'Please provide a search keyword or location');
  }

  const places = await searchPlaces({
    keyword,
    city,
    state,
    country,
    maxResults,
  });

  const results = await enrichPlacesWithEmails(places, { concurrency: 4 });

  res.json({
    success: true,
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

  const savedIds = [];
  let skippedCount = 0;
  const seenKeys = new Set();

  for (const item of incoming) {
    const name = String(item?.name || item?.company || '').trim();
    const company = String(item?.company || item?.name || '').trim();
    if (!name || !company) {
      skippedCount += 1;
      continue;
    }

    const email = String(item?.email || '').trim().toLowerCase();
    const website = String(item?.website || '').trim();
    const normalizedWebsite = normalizeWebsiteForDedup(website);
    const city = String(item?.city || '').trim();

    const batchKey = email
      ? `email:${email}`
      : normalizedWebsite
        ? `web:${normalizedWebsite}`
        : `co:${company.toLowerCase()}|${city.toLowerCase()}`;

    if (seenKeys.has(batchKey)) {
      skippedCount += 1;
      continue;
    }
    seenKeys.add(batchKey);

    const dupConditions = [];
    if (email) dupConditions.push({ email });
    if (website) {
      dupConditions.push({
        website: new RegExp(`^${escapeRegex(normalizedWebsite)}/?$`, 'i'),
      });
    }
    if (!email && !website) {
      dupConditions.push({
        company: new RegExp(`^${escapeRegex(company)}$`, 'i'),
        city: new RegExp(`^${escapeRegex(city)}$`, 'i'),
      });
    }

    const existing = dupConditions.length
      ? await Lead.exists({ $or: dupConditions })
      : null;

    if (existing) {
      skippedCount += 1;
      continue;
    }

    const created = await Lead.create({
      name,
      company,
      email,
      phone: String(item?.phone || '').trim(),
      website,
      city,
      state: String(item?.state || '').trim(),
      country: String(item?.country || '').trim(),
      source: String(item?.source || 'google_places').trim().toLowerCase(),
      type: String(item?.type || 'buyer').trim().toLowerCase(),
      emailStatus: item?.emailStatus || (email ? 'unknown' : 'missing'),
    });

    savedIds.push(created._id);
  }

  res.status(201).json({
    success: true,
    message: `Saved ${savedIds.length} lead(s)${skippedCount ? `, skipped ${skippedCount} duplicate(s)` : ''}`,
    data: {
      savedCount: savedIds.length,
      skippedCount,
      savedIds,
    },
  });
});
