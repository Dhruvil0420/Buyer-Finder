import { Router } from 'express';
import { getMe, getSetupStatus, login, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/setup-status', getSetupStatus);
router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, getMe);

export default router;
