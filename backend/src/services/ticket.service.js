import { Ticket } from '../models/index.js';
import { logEvent } from './eventLog.service.js';
import { EVENT_TYPES, TICKET_STATUS } from '../constants/index.js';
import ApiError from '../utils/ApiError.js';

/**
 * Get tickets with filters and pagination
 */
const getTickets = async (companyId, filters = {}) => {
  const {
    page = 1,
    limit = 20,
    status,
    priority,
    category,
    assignedTo,
    userId,
  } = filters;

  const query = { companyId };
  if (status) query.status = status;
  if (priority) query.priority = priority;
  if (category) query.category = category;
  if (assignedTo) query.assignedTo = assignedTo;
  if (userId) query.userId = userId;

  const total = await Ticket.countDocuments(query);
  const tickets = await Ticket.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('userId', 'name email')
    .populate('assignedTo', 'name email');

  return {
    tickets,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

/**
 * Get a single ticket by ID
 */
const getTicketById = async (companyId, ticketId) => {
  const ticket = await Ticket.findOne({ companyId, _id: ticketId })
    .populate('userId', 'name email phone')
    .populate('assignedTo', 'name email')
    .populate('agentNotes.agentId', 'name email');

  if (!ticket) throw ApiError.notFound('Ticket not found');
  return ticket;
};

/**
 * Update a ticket (admin: status, priority, category, assignment)
 */
const updateTicket = async (companyId, ticketId, updateData, agentId) => {
  const ticket = await Ticket.findOne({ companyId, _id: ticketId });
  if (!ticket) throw ApiError.notFound('Ticket not found');

  const previousStatus = ticket.status;

  if (updateData.status) ticket.status = updateData.status;
  if (updateData.priority) ticket.priority = updateData.priority;
  if (updateData.category) ticket.category = updateData.category;
  if (updateData.assignedTo !== undefined) ticket.assignedTo = updateData.assignedTo;

  // Track resolution time
  if (updateData.status === TICKET_STATUS.RESOLVED && !ticket.resolvedAt) {
    ticket.resolvedAt = new Date();
  }

  // Track first response time
  if (!ticket.firstResponseAt && ticket.assignedTo) {
    ticket.firstResponseAt = new Date();
  }

  await ticket.save();

  // Log events
  const eventType =
    updateData.status === TICKET_STATUS.RESOLVED
      ? EVENT_TYPES.TICKET_RESOLVED
      : EVENT_TYPES.TICKET_UPDATED;

  await logEvent({
    companyId,
    eventType,
    entityType: 'ticket',
    entityId: ticket._id,
    metadata: {
      previousStatus,
      newStatus: ticket.status,
      agentId,
      category: ticket.category,
    },
  });

  return ticket;
};

/**
 * Add agent note to a ticket
 */
const addAgentNote = async (companyId, ticketId, agentId, content) => {
  const ticket = await Ticket.findOne({ companyId, _id: ticketId });
  if (!ticket) throw ApiError.notFound('Ticket not found');

  ticket.agentNotes.push({
    agentId,
    content,
    createdAt: new Date(),
  });

  // Track first response time
  if (!ticket.firstResponseAt) {
    ticket.firstResponseAt = new Date();
  }

  await ticket.save();

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.AGENT_REPLIED,
    entityType: 'ticket',
    entityId: ticket._id,
    metadata: { agentId },
  });

  return ticket;
};

/**
 * Get customer's own tickets
 */
/**
 * Get customer's own tickets
 */
const getCustomerTickets = async (companyId, userId, { page = 1, limit = 20 } = {}) => {
  const query = { companyId, userId };
  const total = await Ticket.countDocuments(query);
  const tickets = await Ticket.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('assignedTo', 'name');

  return {
    tickets,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

/**
 * Submit feedback for a resolved/closed ticket
 */
const submitFeedback = async (companyId, ticketId, userId, { rating, comment }) => {
  const ticket = await Ticket.findOne({ _id: ticketId, companyId, userId });
  if (!ticket) throw ApiError.notFound('Ticket not found or does not belong to you');

  if (ticket.status !== TICKET_STATUS.RESOLVED && ticket.status !== TICKET_STATUS.CLOSED) {
    throw ApiError.badRequest('Feedback can only be submitted for resolved or closed tickets');
  }

  if (!ticket.assignedTo) {
    throw ApiError.badRequest('Cannot submit feedback for a ticket with no assigned agent');
  }

  // Prevent agent from rating themselves if they somehow act as a customer
  if (ticket.assignedTo.toString() === userId.toString()) {
    throw ApiError.forbidden('Agents cannot rate their own tickets');
  }

  const { TicketFeedback } = await import('../models/index.js');
  
  // Check for existing feedback
  const existingFeedback = await TicketFeedback.findOne({ ticketId, userId });
  if (existingFeedback) {
    throw ApiError.conflict('Feedback has already been submitted for this ticket');
  }

  const feedback = await TicketFeedback.create({
    companyId,
    ticketId,
    agentId: ticket.assignedTo,
    userId,
    rating,
    comment,
    channel: ticket.channel,
  });

  return feedback;
};

export {
  getTickets,
  getTicketById,
  updateTicket,
  addAgentNote,
  getCustomerTickets,
  submitFeedback,
};
