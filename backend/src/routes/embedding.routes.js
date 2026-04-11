import { Router } from 'express';
import * as embeddingController from '../controllers/embedding.controller.js';
import { protect, tenantIsolation, requirePermission } from '../middlewares/auth.middleware.js';
import { RESOURCES, ACTIONS } from '../constants/index.js';

const router = Router();

router.use(protect, tenantIsolation);

router.get(
  '/status',
  requirePermission(RESOURCES.EMBEDDINGS, ACTIONS.READ),
  embeddingController.getStatus
);

router.post(
  '/sync',
  requirePermission(RESOURCES.EMBEDDINGS, ACTIONS.CREATE),
  embeddingController.syncEmbeddings
);

router.post(
  '/items/:id',
  requirePermission(RESOURCES.EMBEDDINGS, ACTIONS.CREATE),
  embeddingController.embedSingleItem
);

export default router;
