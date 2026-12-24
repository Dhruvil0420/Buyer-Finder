import asyncHandler from '../middleware/asyncHandler.js';
import * as buyerService from '../services/buyerService.js';

export const getBuyers = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const buyers = await buyerService.listBuyers({ status, search });
  res.json({ success: true, count: buyers.length, data: buyers });
});

export const getStats = asyncHandler(async (_req, res) => {
  const stats = await buyerService.getBuyerStats();
  res.json({ success: true, data: stats });
});

export const getBuyer = asyncHandler(async (req, res) => {
  const buyer = await buyerService.getBuyerById(req.params.id);
  res.json({ success: true, data: buyer });
});

export const createBuyer = asyncHandler(async (req, res) => {
  const buyer = await buyerService.createBuyer(req.body);
  res.status(201).json({ success: true, data: buyer });
});

export const updateBuyer = asyncHandler(async (req, res) => {
  const buyer = await buyerService.updateBuyer(req.params.id, req.body);
  res.json({ success: true, data: buyer });
});

export const deleteBuyer = asyncHandler(async (req, res) => {
  await buyerService.deleteBuyer(req.params.id);
  res.json({ success: true, message: 'Buyer deleted' });
});
