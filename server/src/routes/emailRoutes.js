import { Router } from 'express';
import {
  getEmailHistory,
  getEmailLogs,
  getQuota,
  sendEmails,
} from '../controllers/emailController.js';
import { uploadPdfSingle } from '../middleware/upload.js';

const router = Router();

router.get('/quota', getQuota);
router.get('/logs', getEmailLogs);
router.get('/history', getEmailHistory);
router.post('/send', uploadPdfSingle, sendEmails);

export default router;
