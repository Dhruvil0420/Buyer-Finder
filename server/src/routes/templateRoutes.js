import { Router } from 'express';
import {
  createTemplate,
  deleteTemplate,
  getTemplate,
  getTemplates,
  updateTemplate,
} from '../controllers/templateController.js';

const router = Router();

router.route('/').get(getTemplates).post(createTemplate);
router.route('/:id').get(getTemplate).patch(updateTemplate).put(updateTemplate).delete(deleteTemplate);

export default router;
