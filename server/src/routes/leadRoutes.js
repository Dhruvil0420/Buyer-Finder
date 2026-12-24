import { Router } from 'express';
import {
  getLeads,
  getLead,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
  uploadLeadsCsv,
  classifyLeads,
} from '../controllers/leadController.js';
import { uploadCsvSingle } from '../middleware/upload.js';

const router = Router();

router.post('/upload', uploadCsvSingle, uploadLeadsCsv);
router.post('/classify', classifyLeads);
router.post('/bulk-delete', bulkDeleteLeads);
router.route('/').get(getLeads).post(createLead);
router.route('/:id').get(getLead).patch(updateLead).put(updateLead).delete(deleteLead);

export default router;
