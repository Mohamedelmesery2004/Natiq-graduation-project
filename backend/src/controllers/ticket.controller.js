import * as ticketService from '../services/ticket.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { getIO } from '../sockets/index.js';

/**
 * GET /api/v1/tickets/my
 * Customer gets their own tickets
 */
const getMyTickets = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const result = await ticketService.getCustomerTickets(req.companyId, req.userId, {
    page: parseInt(page) || 1,
    limit: parseInt(limit) || 20,
  });
  sendSuccess(res, result);
});

/**
 * POST /api/v1/tickets/:ticketId/reply
 * Customer adds a reply/follow-up to their ticket
 */
const customerReply = asyncHandler(async (req, res) => {
  const { ticketId } = req.params;
  const { content } = req.body;

  const ticket = await ticketService.addAgentNote(req.companyId, ticketId, req.userId, content);

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:updated', {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      update: 'customer_reply',
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket });
});

/**
 * POST /api/v1/tickets/:ticketId/feedback
 * Customer submits feedback for a resolved/closed ticket
 */
const submitFeedback = asyncHandler(async (req, res) => {
  const { ticketId } = req.params;
  const { rating, comment } = req.body;

  const feedback = await ticketService.submitFeedback(
    req.companyId,
    ticketId,
    req.userId,
    { rating, comment }
  );

  sendSuccess(res, { feedback }, 'Feedback submitted successfully');
});

export { getMyTickets, customerReply, submitFeedback };
