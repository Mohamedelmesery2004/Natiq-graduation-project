import { Router } from 'express';
import * as ticketController from '../controllers/ticket.controller.js';
import { protect, tenantIsolation, requirePermission } from '../middlewares/auth.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import * as ticketValidator from '../validators/ticket.validator.js';
import { RESOURCES, ACTIONS } from '../constants/index.js';

const router = Router();

router.use(protect, tenantIsolation);

router.get(
  '/my',
  requirePermission(RESOURCES.TICKETS, ACTIONS.READ),
  ticketController.getMyTickets
);

router.post(
  '/:ticketId/reply',
  requirePermission(RESOURCES.TICKETS, ACTIONS.READ),
  validate(ticketValidator.customerReply),
  ticketController.customerReply
);

router.post(
  '/:ticketId/feedback',
  requirePermission(RESOURCES.TICKETS, ACTIONS.READ), // Assuming if they can read the ticket they can submit feedback on it
  validate(ticketValidator.submitFeedback),
  ticketController.submitFeedback
);

export default router;
