import mongoose from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Lead from '../models/Lead.js';
import * as leadService from '../services/leadService.js';
import { importLeadsFromCsv } from '../services/csvService.js';
import { classifyLeadsWithGemini } from '../services/geminiService.js';

export const getLeads = asyncHandler(async (req, res) => {
  const result = await leadService.listLeads(req.query);
  res.json({
    success: true,
    data: result.leads,
    pagination: result.pagination,
    facets: result.facets,
  });
});

export const getLead = asyncHandler(async (req, res) => {
  const lead = await leadService.getLeadById(req.params.id);
  res.json({ success: true, data: lead });
});

export const createLead = asyncHandler(async (req, res) => {
  const lead = await leadService.createLead(req.body);
  res.status(201).json({ success: true, data: lead });
});

export const updateLead = asyncHandler(async (req, res) => {
  const lead = await leadService.updateLead(req.params.id, req.body);
  res.json({ success: true, data: lead });
});

export const deleteLead = asyncHandler(async (req, res) => {
  await leadService.deleteLead(req.params.id);
  res.json({ success: true, message: 'Lead deleted' });
});

export const bulkDeleteLeads = asyncHandler(async (req, res) => {
  const result = await leadService.bulkDeleteLeads(req.body?.ids);
  res.json({
    success: true,
    message: `Deleted ${result.deletedCount} lead(s)`,
    data: result,
  });
});

export const uploadLeadsCsv = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please attach a CSV file using the "file" field');
  }

  const summary = await importLeadsFromCsv(req.file.buffer);

  res.status(200).json({
    success: true,
    message: `Processed ${summary.totalRows} row(s): ${summary.added} added, ${summary.skipped} skipped, ${summary.failed} failed`,
    data: summary,
  });
});

export const classifyLeads = asyncHandler(async (req, res) => {
  const { ids, onlyUnclassified = false, limit = 100 } = req.body || {};
  const safeLimit = Math.min(200, Math.max(1, Number.parseInt(limit, 10) || 100));

  let query = {};
  if (Array.isArray(ids) && ids.length > 0) {
    const invalidIds = ids.filter((id) => !mongoose.Types.ObjectId.isValid(id));
    if (invalidIds.length > 0) {
      throw new ApiError(400, 'One or more lead IDs are invalid');
    }
    query = { _id: { $in: ids } };
  } else if (onlyUnclassified) {
    query = { classification: { $nin: ['business', 'individual', 'unknown'] } };
  }

  const leads = await Lead.find(query)
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  if (leads.length === 0) {
    return res.json({
      success: true,
      message: 'No leads found to classify',
      data: {
        total: 0,
        updated: 0,
        counts: { business: 0, individual: 0, unknown: 0 },
        results: [],
      },
    });
  }

  const classified = await classifyLeadsWithGemini(leads);

  const counts = { business: 0, individual: 0, unknown: 0 };
  const bulkOps = classified.map((item) => {
    counts[item.type] = (counts[item.type] || 0) + 1;
    // Save AI classification separately so buyer type (retailer/wholesaler/etc.) is preserved
    return {
      updateOne: {
        filter: { _id: item.id },
        update: { $set: { classification: item.type } },
      },
    };
  });

  if (bulkOps.length > 0) {
    await Lead.bulkWrite(bulkOps);
  }

  return res.json({
    success: true,
    message: `Classified ${classified.length} lead(s): ${counts.business} business, ${counts.individual} individual, ${counts.unknown} unknown`,
    data: {
      total: classified.length,
      updated: classified.length,
      counts,
      results: classified.map((item) => ({ id: item.id, classification: item.type })),
    },
  });
});
