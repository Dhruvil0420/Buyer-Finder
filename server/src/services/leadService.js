import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import ApiError from '../utils/ApiError.js';

const ALLOWED_FIELDS = [
  'name',
  'company',
  'email',
  'phone',
  'website',
  'city',
  'state',
  'country',
  'source',
  'type',
  'classification',
  'emailStatus',
  'contacted',
  'unsubscribed',
];

const SORTABLE_FIELDS = new Set([
  'createdAt',
  'name',
  'company',
  'email',
  'country',
  'source',
  'type',
  'classification',
  'emailStatus',
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickLeadFields(payload = {}) {
  const data = {};
  for (const field of ALLOWED_FIELDS) {
    if (payload[field] !== undefined) {
      data[field] = payload[field];
    }
  }
  return data;
}

export async function listLeads({
  search,
  source,
  type,
  classification,
  emailStatus,
  country,
  state,
  city,
  page = 1,
  limit = 10,
  sortBy = 'createdAt',
  sortOrder = 'desc',
} = {}) {
  const filter = {};

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [
      { name: regex },
      { company: regex },
      { email: regex },
      { phone: regex },
      { website: regex },
      { city: regex },
      { state: regex },
      { country: regex },
    ];
  }

  if (source && source !== 'all') {
    filter.source = source.trim().toLowerCase();
  }
  if (type && type !== 'all') {
    filter.type = type.trim().toLowerCase();
  }
  if (classification && classification !== 'all') {
    const cls = classification.trim().toLowerCase();
    filter.classification = cls === 'unclassified' ? '' : cls;
  }
  if (emailStatus && emailStatus !== 'all') {
    filter.emailStatus = emailStatus.trim().toLowerCase();
  }
  if (country && country !== 'all') {
    filter.country = new RegExp(`^${escapeRegex(country.trim())}$`, 'i');
  }
  if (state && state !== 'all') {
    filter.state = new RegExp(`^${escapeRegex(state.trim())}$`, 'i');
  }
  if (city && city !== 'all') {
    filter.city = new RegExp(`^${escapeRegex(city.trim())}$`, 'i');
  }

  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
  const safeSortBy = SORTABLE_FIELDS.has(sortBy) ? sortBy : 'createdAt';
  const safeSortOrder = sortOrder === 'asc' ? 1 : -1;
  const skip = (safePage - 1) * safeLimit;

  const [leads, total, sources, types, countries] = await Promise.all([
    Lead.find(filter)
      .sort({ [safeSortBy]: safeSortOrder })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Lead.countDocuments(filter),
    Lead.distinct('source'),
    Lead.distinct('type'),
    Lead.distinct('country'),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  return {
    leads,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
    facets: {
      sources: sources.filter(Boolean).sort(),
      types: types.filter(Boolean).sort(),
      countries: countries.filter(Boolean).sort(),
    },
  };
}

export async function getLeadById(id) {
  const lead = await Lead.findById(id).lean();
  if (!lead) {
    throw new ApiError(404, 'Lead not found');
  }
  return lead;
}

export async function createLead(payload) {
  const data = pickLeadFields(payload);
  return Lead.create(data);
}

export async function updateLead(id, payload) {
  const updates = pickLeadFields(payload);
  const lead = await Lead.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).lean();

  if (!lead) {
    throw new ApiError(404, 'Lead not found');
  }

  return lead;
}

export async function deleteLead(id) {
  const lead = await Lead.findByIdAndDelete(id).lean();
  if (!lead) {
    throw new ApiError(404, 'Lead not found');
  }
  return lead;
}

export async function bulkDeleteLeads(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ApiError(400, 'Please provide a non-empty array of lead IDs');
  }

  const invalidIds = ids.filter((id) => !mongoose.Types.ObjectId.isValid(id));
  if (invalidIds.length > 0) {
    throw new ApiError(400, 'One or more lead IDs are invalid');
  }

  const result = await Lead.deleteMany({ _id: { $in: ids } });
  return { deletedCount: result.deletedCount };
}
