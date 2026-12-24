import { Router } from 'express';
import {
  getLeads,
  getLead,
  createLead,
  updateLead,
  deleteLead,
  bulkDeleteLeads,
} from '../controllers/leadController.js';

const router = Router();

router.post('/bulk-delete', bulkDeleteLeads);
router.route('/').get(getLeads).post(createLead);
router.route('/:id').get(getLead).patch(updateLead).put(updateLead).delete(deleteLead);

export default router;
