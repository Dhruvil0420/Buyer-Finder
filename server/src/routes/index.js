import { Router } from 'express';
import mongoose from 'mongoose';
import buyerRoutes from './buyerRoutes.js';
import leadRoutes from './leadRoutes.js';
import discoveryRoutes from './discoveryRoutes.js';
import emailRoutes from './emailRoutes.js';
import reportRoutes from './reportRoutes.js';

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

router.use('/buyers', buyerRoutes);
router.use('/leads', leadRoutes);
router.use('/discovery', discoveryRoutes);
router.use('/emails', emailRoutes);
router.use('/reports', reportRoutes);

export default router;
