import { Router } from 'express';
import mongoose from 'mongoose';
import buyerRoutes from './buyerRoutes.js';
import leadRoutes from './leadRoutes.js';
import discoveryRoutes from './discoveryRoutes.js';
import emailRoutes from './emailRoutes.js';
import reportRoutes from './reportRoutes.js';
import templateRoutes from './templateRoutes.js';
import campaignRoutes from './campaignRoutes.js';
import { getMailConfig } from '../services/mailService.js';

const router = Router();

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    database: DB_STATES[mongoose.connection.readyState] || 'unknown',
    timestamp: new Date().toISOString(),
  });
});

// Safe configuration status endpoint (never exposes secret values)
router.get('/settings/status', (_req, res) => {
  const mail = getMailConfig();
  res.json({
    success: true,
    data: {
      database: DB_STATES[mongoose.connection.readyState] || 'unknown',
      googlePlacesConfigured: Boolean(process.env.GOOGLE_PLACES_API_KEY),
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
