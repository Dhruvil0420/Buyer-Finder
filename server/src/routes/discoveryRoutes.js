import { Router } from 'express';
import { saveDiscoveredLeads, searchBuyers } from '../controllers/discoveryController.js';

const router = Router();

router.post('/search', searchBuyers);
router.post('/save', saveDiscoveredLeads);

export default router;
