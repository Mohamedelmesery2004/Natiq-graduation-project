import { Router } from 'express';
import * as platformController from '../controllers/platform.controller.js';
import { protect, allowRoles } from '../middlewares/auth.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import * as companyValidator from '../validators/company.validator.js';
import { ROLES } from '../constants/index.js';

const router = Router();

// All platform routes require super admin
router.use(protect, allowRoles(ROLES.PLATFORM_SUPER_ADMIN));

router.post(
  '/companies',
  validate(companyValidator.createCompany),
  platformController.createCompany
);

router.get('/companies', platformController.listCompanies);

router.get('/companies/:id', platformController.getCompany);

router.patch(
  '/companies/:id',
  validate(companyValidator.updateCompany),
  platformController.updateCompany
);

router.post('/companies/:id/initial-admin', platformController.createInitialAdmin);

export default router;
