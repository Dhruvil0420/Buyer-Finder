import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import * as leadService from '../services/leadService.js';
import { importLeadsFromCsv } from '../services/csvService.js';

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
