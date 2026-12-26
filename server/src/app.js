import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import routes from './routes/index.js';
import connectDB from './config/db.js';
import ApiError from './utils/ApiError.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

function getAllowedOrigins() {
  return (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

app.use(
  cors({
    origin(origin, callback) {
      const allowedOrigins = getAllowedOrigins();
      // Allow non-browser requests (no Origin header) and configured origins
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, `Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (_req, res) => {
  res.json({
    success: true,
    name: 'Buyer Outreach Dashboard API',
    status: 'ok',
    health: '/api/health',
  });
});

// Ensure MongoDB connects on serverless cold starts when MONGO_URI is configured
app.use('/api', async (req, _res, next) => {
  if (req.path === '/health' || mongoose.connection.readyState === 1 || !process.env.MONGO_URI) {
    return next();
  }
  try {
    await connectDB();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
