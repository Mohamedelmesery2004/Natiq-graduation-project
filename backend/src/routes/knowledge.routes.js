import { Router } from 'express';
import * as knowledgeController from '../controllers/knowledge.controller.js';
import { protect, tenantIsolation, requirePermission } from '../middlewares/auth.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import * as knowledgeValidator from '../validators/knowledge.validator.js';
import { RESOURCES, ACTIONS } from '../constants/index.js';

const router = Router();

router.use(protect, tenantIsolation);

router.post(
  '/',
  requirePermission(RESOURCES.KNOWLEDGE_BASE, ACTIONS.CREATE),
  validate(knowledgeValidator.createKnowledge),
  knowledgeController.createKnowledgeItem
);

router.get(
  '/',
  requirePermission(RESOURCES.KNOWLEDGE_BASE, ACTIONS.READ),
  validate(knowledgeValidator.listKnowledge),
  knowledgeController.listKnowledgeItems
);

router.get(
  '/:id',
  requirePermission(RESOURCES.KNOWLEDGE_BASE, ACTIONS.READ),
  knowledgeController.getKnowledgeItem
);

router.put(
  '/:id',
  requirePermission(RESOURCES.KNOWLEDGE_BASE, ACTIONS.UPDATE),
  validate(knowledgeValidator.updateKnowledge),
  knowledgeController.updateKnowledgeItem
);

router.delete(
  '/:id',
  requirePermission(RESOURCES.KNOWLEDGE_BASE, ACTIONS.DELETE),
  knowledgeController.deleteKnowledgeItem
);

export default router;
