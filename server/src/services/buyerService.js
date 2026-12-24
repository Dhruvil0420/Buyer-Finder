import Buyer from '../models/Buyer.js';
import ApiError from '../utils/ApiError.js';

export async function listBuyers({ status, search } = {}) {
  const filter = {};

  if (status && status !== 'all') {
    filter.status = status;
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { company: regex }, { role: regex }];
  }

  return Buyer.find(filter).sort({ createdAt: -1 }).lean();
}

export async function getBuyerById(id) {
  const buyer = await Buyer.findById(id).lean();
  if (!buyer) {
    throw new ApiError(404, 'Buyer not found');
  }
  return buyer;
}

export async function createBuyer(payload) {
  const data = {
    name: payload.name,
    email: payload.email,
    company: payload.company,
    role: payload.role,
    status: payload.status,
    notes: payload.notes,
  };

  if (payload.status === 'contacted' || payload.status === 'replied') {
    data.lastContactedAt = new Date();
  }

  return Buyer.create(data);
}

export async function updateBuyer(id, payload) {
  const updates = {};
  const allowedFields = ['name', 'email', 'company', 'role', 'status', 'notes', 'lastContactedAt'];

  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field];
    }
  }

  if ((updates.status === 'contacted' || updates.status === 'replied') && !updates.lastContactedAt) {
    updates.lastContactedAt = new Date();
  }

  const buyer = await Buyer.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).lean();

  if (!buyer) {
    throw new ApiError(404, 'Buyer not found');
  }

  return buyer;
}

export async function deleteBuyer(id) {
  const buyer = await Buyer.findByIdAndDelete(id).lean();
  if (!buyer) {
    throw new ApiError(404, 'Buyer not found');
  }
  return buyer;
}

export async function getBuyerStats() {
  const [total, grouped] = await Promise.all([
    Buyer.countDocuments(),
    Buyer.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const byStatus = {
    new: 0,
    contacted: 0,
    replied: 0,
    qualified: 0,
    archived: 0,
  };

  for (const entry of grouped) {
    if (entry._id in byStatus) {
      byStatus[entry._id] = entry.count;
    }
  }

  return {
    total,
    ...byStatus,
  };
}
