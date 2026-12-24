import { Router } from 'express';
import { getEmailLogs, getQuota, sendEmails } from '../controllers/emailController.js';
import { uploadPdfSingle } from '../middleware/upload.js';

const router = Router();

router.get('/quota', getQuota);
router.get('/logs', getEmailLogs);
router.post('/send', uploadPdfSingle, sendEmails);

export default router;
