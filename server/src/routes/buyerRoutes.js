import { Router } from 'express';
import {
  getBuyers,
  getStats,
  getBuyer,
  createBuyer,
  updateBuyer,
  deleteBuyer,
} from '../controllers/buyerController.js';

const router = Router();

router.get('/stats', getStats);
router.route('/').get(getBuyers).post(createBuyer);
router.route('/:id').get(getBuyer).patch(updateBuyer).delete(deleteBuyer);

export default router;
