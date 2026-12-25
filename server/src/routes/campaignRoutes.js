import { Router } from 'express';
import {
  createCampaign,
  deleteCampaign,
  downloadCampaignAttachment,
  getCampaign,
  getCampaigns,
  pauseCampaign,
  previewAudience,
  removeCampaignAttachment,
  resumeCampaign,
  runCampaignNow,
  scheduleCampaign,
  updateCampaign,
  uploadCampaignAttachment,
} from '../controllers/campaignController.js';
import { uploadPdfSingle } from '../middleware/upload.js';

const router = Router();

router.post('/preview-audience', previewAudience);
router.route('/').get(getCampaigns).post(createCampaign);
router.route('/:id').get(getCampaign).patch(updateCampaign).put(updateCampaign).delete(deleteCampaign);
router
  .route('/:id/attachment')
  .get(downloadCampaignAttachment)
  .post(uploadPdfSingle, uploadCampaignAttachment)
  .delete(removeCampaignAttachment);
router.post('/:id/schedule', scheduleCampaign);
router.post('/:id/pause', pauseCampaign);
router.post('/:id/resume', resumeCampaign);
router.post('/:id/run', runCampaignNow);

export default router;
