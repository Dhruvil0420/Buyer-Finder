import ApiError from '../utils/ApiError.js';
import { verifyToken } from '../utils/auth.js';

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return next(new ApiError(401, 'Authentication required. Please sign in.'));
  }

  let payload;
  try {
    payload = verifyToken(match[1]);
  } catch (err) {
    return next(new ApiError(500, err.message));
  }

  if (!payload || !payload.sub) {
    return next(new ApiError(401, 'Session expired or invalid. Please sign in again.'));
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  };
  return next();
}
