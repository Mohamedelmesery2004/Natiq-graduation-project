import * as ticketService from '../services/ticket.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { getIO } from '../sockets/index.js';

/**
 * GET /api/v1/admin/tickets
 */
const listTickets = asyncHandler(async (req, res) => {
  const result = await ticketService.getTickets(req.companyId, {
    page: parseInt(req.query.page) || 1,
    limit: parseInt(req.query.limit) || 20,
    status: req.query.status,
    priority: req.query.priority,
    category: req.query.category,
    assignedTo: req.query.assignedTo,
    userId: req.query.userId,
  });
  sendSuccess(res, result);
});

/**
 * GET /api/v1/admin/tickets/:ticketId
 */
const getTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.getTicketById(req.companyId, req.params.ticketId);
  sendSuccess(res, { ticket });
});

/**
 * PATCH /api/v1/admin/tickets/:ticketId
 */
const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.updateTicket(
    req.companyId,
    req.params.ticketId,
    req.body,
    req.userId
  );

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:updated', {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      status: ticket.status,
      assignedTo: ticket.assignedTo,
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Ticket updated');
});

/**
 * POST /api/v1/admin/tickets/:ticketId/notes
 */
const addNote = asyncHandler(async (req, res) => {
  const ticket = await ticketService.addAgentNote(
    req.companyId,
    req.params.ticketId,
    req.userId,
    req.body.content
  );

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:updated', {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      update: 'agent_note_added',
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Note added');
});

export { listTickets, getTicket, updateTicket, addNote };
