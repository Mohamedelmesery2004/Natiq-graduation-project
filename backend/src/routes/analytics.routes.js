import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller.js';
import { protect, tenantIsolation, requirePermission, allowRoles } from '../middlewares/auth.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import * as analyticsValidator from '../validators/analytics.validator.js';
import { RESOURCES, ACTIONS, ROLES } from '../constants/index.js';

const router = Router();

router.use(protect, tenantIsolation);

router.get(
  '/overview',
  requirePermission(RESOURCES.ANALYTICS, ACTIONS.READ),
  validate(analyticsValidator.overview),
  analyticsController.getOverview
);

router.get(
  '/agents/overview',
  allowRoles(ROLES.PLATFORM_SUPER_ADMIN, ROLES.COMPANY_MANAGER, ROLES.TEAM_LEADER),
  validate(analyticsValidator.overview),
  analyticsController.getAgentsOverview
);

export default router;
