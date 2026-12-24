import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import Template from '../models/Template.js';

export const getTemplates = asyncHandler(async (req, res) => {
  const { category, search } = req.query;
  const filter = {};

  if (category && category !== 'all') {
    filter.category = String(category).trim().toLowerCase();
  }

  if (search && String(search).trim()) {
    const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { subject: regex }, { body: regex }];
  }

  const templates = await Template.find(filter).sort({ isDefault: -1, createdAt: -1 }).lean();
  res.json({ success: true, count: templates.length, data: templates });
});

export const getTemplate = asyncHandler(async (req, res) => {
  const template = await Template.findById(req.params.id).lean();
  if (!template) throw new ApiError(404, 'Template not found');
  res.json({ success: true, data: template });
});

export const createTemplate = asyncHandler(async (req, res) => {
  const template = await Template.create({
    name: req.body?.name,
    category: req.body?.category || 'intro',
    subject: req.body?.subject,
    body: req.body?.body,
    isDefault: Boolean(req.body?.isDefault),
  });
  res.status(201).json({ success: true, data: template });
});

export const updateTemplate = asyncHandler(async (req, res) => {
  const allowed = ['name', 'category', 'subject', 'body', 'isDefault'];
  const updates = {};
  for (const field of allowed) {
    if (req.body?.[field] !== undefined) updates[field] = req.body[field];
  }

  const template = await Template.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).lean();

  if (!template) throw new ApiError(404, 'Template not found');
  res.json({ success: true, data: template });
});

export const deleteTemplate = asyncHandler(async (req, res) => {
  const template = await Template.findByIdAndDelete(req.params.id).lean();
  if (!template) throw new ApiError(404, 'Template not found');
  res.json({ success: true, message: 'Template deleted' });
});
