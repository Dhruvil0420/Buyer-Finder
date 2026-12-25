import asyncHandler from '../middleware/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import User from '../models/User.js';
import { hashPassword, signToken, verifyPassword } from '../utils/auth.js';

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export const getSetupStatus = asyncHandler(async (_req, res) => {
  const count = await User.countDocuments();
  res.json({
    success: true,
    data: {
      hasUsers: count > 0,
      userCount: count,
    },
  });
});

export const register = asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!name) throw new ApiError(400, 'Name is required');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new ApiError(400, 'Please provide a valid email address');
  }
  if (password.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters');
  }

  const userCount = await User.countDocuments();
  // Lock registration after the first admin account is created
  if (userCount > 0) {
    throw new ApiError(403, 'Registration is closed. Please sign in with an existing account.');
  }

  const existing = await User.exists({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const user = await User.create({
    name,
    email,
    passwordHash: hashPassword(password),
    role: 'admin',
  });

  const token = signToken({
    sub: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role,
  });

  res.status(201).json({
    success: true,
    data: { token, user: sanitizeUser(user) },
  });
});

export const login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const token = signToken({
    sub: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role,
  });

  res.json({
    success: true,
    data: { token, user: sanitizeUser(user) },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).lean();
  if (!user) throw new ApiError(401, 'User account not found');
  res.json({
    success: true,
    data: { user: sanitizeUser(user) },
  });
});
