import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './authRoutes.js';
import buyerRoutes from './buyerRoutes.js';
import leadRoutes from './leadRoutes.js';
import discoveryRoutes from './discoveryRoutes.js';
import emailRoutes from './emailRoutes.js';
import reportRoutes from './reportRoutes.js';
import templateRoutes from './templateRoutes.js';
import campaignRoutes from './campaignRoutes.js';
import { requireAuth } from '../middleware/auth.js';
import { getMailConfig } from '../services/mailService.js';
import { hasRealGoogleKey, resolveDiscoveryProvider } from '../services/placesService.js';
import { runDueCampaigns } from '../controllers/campaignController.js';

const router = Router();

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

// Public endpoints
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    database: DB_STATES[mongoose.connection.readyState] || 'unknown',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);

// Serverless cron trigger: accepts Authorization: Bearer <CRON_SECRET> OR valid user JWT
function requireCronOrAuth(req, res, next) {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  const header = req.headers.authorization || '';
  if (cronSecret && header === `Bearer ${cronSecret}`) {
    return next();
  }
  return requireAuth(req, res, next);
}

router.post('/campaigns/run-due', requireCronOrAuth, runDueCampaigns);
router.get('/campaigns/run-due', requireCronOrAuth, runDueCampaigns);

// All operational routes require authentication
router.use(requireAuth);

router.get('/settings/status', (_req, res) => {
  const mail = getMailConfig();
  res.json({
    success: true,
    data: {
      database: DB_STATES[mongoose.connection.readyState] || 'unknown',
      discoveryProvider: resolveDiscoveryProvider(),
      googlePlacesConfigured: hasRealGoogleKey(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      geminiModel: process.env.GEMINI_MODEL || '',
      gmailConfigured: Boolean(mail.user && mail.pass),
      emailFromName: mail.fromName,
      dailyLimit: mail.dailyLimit,
      sendDelayMs: mail.delayMs,
      unsubscribeText: mail.unsubscribeText,
      clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
      nodeEnv: process.env.NODE_ENV || 'development',
    },
  });
});

router.use('/buyers', buyerRoutes);
router.use('/leads', leadRoutes);
router.use('/discovery', discoveryRoutes);
router.use('/emails', emailRoutes);
router.use('/reports', reportRoutes);
router.use('/templates', templateRoutes);
router.use('/campaigns', campaignRoutes);

export default router;
