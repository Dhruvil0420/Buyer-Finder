import { Router } from 'express';
import {
  createCampaign,
  deleteCampaign,
  getCampaign,
  getCampaigns,
  pauseCampaign,
  previewAudience,
  resumeCampaign,
  runCampaignNow,
  scheduleCampaign,
  updateCampaign,
} from '../controllers/campaignController.js';

const router = Router();

router.post('/preview-audience', previewAudience);
router.route('/').get(getCampaigns).post(createCampaign);
router.route('/:id').get(getCampaign).patch(updateCampaign).put(updateCampaign).delete(deleteCampaign);
router.post('/:id/schedule', scheduleCampaign);
router.post('/:id/pause', pauseCampaign);
router.post('/:id/resume', resumeCampaign);
router.post('/:id/run', runCampaignNow);

export default router;
