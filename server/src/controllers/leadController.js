import asyncHandler from '../middleware/asyncHandler.js';
import * as leadService from '../services/leadService.js';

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
