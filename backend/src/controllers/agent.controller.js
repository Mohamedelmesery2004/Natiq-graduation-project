import axios from 'axios';
import path from 'path';
import * as agentService from '../services/agent.service.js';
import { User, Company, ChatSession } from '../models/index.js';
import { generateToken } from '../middlewares/auth.middleware.js';
import { ROLES, CHANNELS } from '../constants/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { getIO } from '../sockets/index.js';
import config from '../config/index.js';

/**
 * POST /api/v1/agent/auth/login
 * Agent-specific login with role validation
 */
const login = asyncHandler(async (req, res) => {
  const { email, password, companySlug } = req.body;

  const company = await Company.findOne({ slug: companySlug, isActive: true });
  if (!company) throw ApiError.unauthorized('Invalid company or credentials');

  const user = await User.findOne({ companyId: company._id, email });
  if (!user) throw ApiError.unauthorized('Invalid email or password');
  if (!user.isActive) throw ApiError.unauthorized('Account is deactivated');
  if (user.role !== ROLES.AGENT) throw ApiError.forbidden('This login is for agents only');

  const isMatch = await user.comparePassword(password);
  if (!isMatch) throw ApiError.unauthorized('Invalid email or password');

  user.lastLogin = new Date();
  await user.save();

  const token = generateToken(user);

  sendSuccess(res, { user: user.toJSON(), token }, 'Agent login successful');
});

/**
 * GET /api/v1/agent/profile
 */
const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId)
    .select('-passwordHash')
    .populate('companyId', 'name slug');
  if (!user) throw ApiError.notFound('User not found');
  sendSuccess(res, { user });
});

/**
 * PATCH /api/v1/agent/profile
 */
const updateProfile = asyncHandler(async (req, res) => {
  const updateData = req.body || {};

  // If a file was uploaded, set profileImage to the served URL
  if (req.file) {
    updateData.profileImage = `/uploads/${req.file.filename}`;
  }

  if (!Object.keys(updateData).length) {
    throw ApiError.badRequest('No fields to update');
  }

  // If changing password, verify current password first
  if (updateData.password) {
    const userWithPassword = await User.findById(req.userId);
    const isMatch = await userWithPassword.comparePassword(updateData.currentPassword);
    if (!isMatch) throw ApiError.badRequest('Current password is incorrect');
  }

  const updatedUser = await agentService.updateAgentProfile(req.userId, updateData);
  sendSuccess(res, { user: updatedUser }, 'Profile updated');
});

/**
 * POST /api/v1/agent/tickets/:ticketId/claim
 */
const claimTicket = asyncHandler(async (req, res) => {
  const ticket = await agentService.claimTicket(req.companyId, req.params.ticketId, req.userId);

  // Notify the customer on their channel that an agent has claimed the ticket
  if (ticket.context?.sessionId) {
    const session = await ChatSession.findOne({
      companyId: req.companyId,
      sessionId: ticket.context.sessionId,
    });

    if (session) {
      const customer = await User.findById(session.userId);
      const company = await Company.findById(req.companyId);

      if (session.channel === CHANNELS.TELEGRAM && customer?.telegramChatId) {
        const botToken = company?.channelsConfig?.telegram?.botToken || config.telegram.botToken;
        try {
          await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            chat_id: customer.telegramChatId,
            text: `An agent (*${req.user.name}*) has picked up your ticket *#${ticket.ticketNumber}* and will assist you shortly. Please stay connected!`,
            parse_mode: 'Markdown',
          });
        } catch (err) {
          console.error('Telegram claim notify error:', err.response?.data || err.message);
        }
      }

      if (session.channel === CHANNELS.WEB) {
        try {
          const io = getIO();
          io.of('/webchat').to(`session:${session.sessionId}`).emit('chat:message', {
            sessionId: session.sessionId,
            message: {
              role: 'system',
              content: `Agent ${req.user.name} has joined the conversation and will assist you.`,
              timestamp: new Date(),
              meta: { type: 'agent_claimed', agentId: req.userId, agentName: req.user.name },
            },
          });
        } catch (err) {
          console.error('Socket emit error:', err.message);
        }
      }
    }
  }

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:assigned', {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      agentId: req.userId,
      agentName: req.user.name,
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Ticket claimed');
});

/**
 * POST /api/v1/agent/tickets/:ticketId/reply
 * Sends agent reply to the customer's channel (Telegram/webchat) in real-time
 */
const replyToTicket = asyncHandler(async (req, res) => {
  const { ticket, session } = await agentService.agentReplyToTicket(
    req.companyId,
    req.params.ticketId,
    req.userId,
    req.body.content
  );

  // Send to customer's channel
  if (session) {
    const customer = await User.findById(session.userId);
    const company = await Company.findById(req.companyId);

    if (session.channel === CHANNELS.TELEGRAM && customer?.telegramChatId) {
      const botToken = company?.channelsConfig?.telegram?.botToken || config.telegram.botToken;
      try {
        await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          chat_id: customer.telegramChatId,
          text: req.body.content,
        });
      } catch (err) {
        console.error('Telegram send error:', err.response?.data || err.message);
      }
    }

    // Notify webchat customers via socket
    if (session.channel === CHANNELS.WEB) {
      try {
        const io = getIO();
        io.of('/webchat').to(`session:${session.sessionId}`).emit('chat:message', {
          sessionId: session.sessionId,
          message: {
            role: 'agent',
            content: req.body.content,
            timestamp: new Date(),
            meta: { agentId: req.userId, agentName: req.user.name },
          },
        });
      } catch (err) {
        console.error('Socket emit error:', err.message);
      }
    }
  }

  // Emit to admin namespace (ticket room + company room) for real-time updates
  try {
    const io = getIO();
    const payload = {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      sessionId: session?.sessionId || null,
      agentId: req.userId,
      agentName: req.user.name,
      content: req.body.content,
      role: 'agent',
      createdAt: new Date(),
    };
    io.of('/admin').to(`company:${req.companyId}:ticket:${ticket._id}`).emit('ticket:message:new', payload);
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:message:new', payload);
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Reply sent');
});

/**
 * POST /api/v1/agent/tickets/:ticketId/media-reply
 * Agent sends a media reply to the customer
 */
const replyMediaToTicket = asyncHandler(async (req, res) => {
  const { ticketId } = req.params;
  const { content } = req.body;

  if (!req.file) {
    throw ApiError.badRequest('No media file provided');
  }

  // Determine media type
  const mediaType = req.file.mimetype.startsWith('image/') ? 'image' :
                   req.file.mimetype.startsWith('video/') ? 'video' :
                   req.file.mimetype.startsWith('audio/') ? 'audio' : 'file';

  const relativePath = path.relative(process.cwd(), req.file.path);
  const mediaUrl = `/${relativePath.replace(/\\/g, '/')}`;

  const media = {
    url: mediaUrl,
    type: mediaType,
    fileName: req.file.originalname,
    fileSize: req.file.size,
    mimeType: req.file.mimetype,
  };

  const { ticket, session } = await agentService.agentReplyToTicket(
    req.companyId,
    ticketId,
    req.userId,
    content || `[Sent a ${mediaType}: ${req.file.originalname}]`,
    media
  );

  // Notify webchat customers via socket
  if (session && session.channel === CHANNELS.WEB) {
    try {
      const io = getIO();
      io.of('/webchat').to(`session:${session.sessionId}`).emit('chat:message', {
        sessionId: session.sessionId,
        message: {
          role: 'agent',
          content: content,
          ...media,
          timestamp: new Date(),
          meta: { agentId: req.userId, agentName: req.user.name },
        },
      });
    } catch (err) {
      console.error('Socket emit error:', err.message);
    }
  }

  // Emit to admin namespace
  try {
    const io = getIO();
    const payload = {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      sessionId: session?.sessionId || null,
      agentId: req.userId,
      agentName: req.user.name,
      content: content,
      ...media,
      role: 'agent',
      createdAt: new Date(),
    };
    io.of('/admin').to(`company:${req.companyId}:ticket:${ticket._id}`).emit('ticket:message:new', payload);
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:message:new', payload);
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Media reply sent');
});

/**
 * POST /api/v1/agent/tickets/:ticketId/resolve
 */
const resolveTicket = asyncHandler(async (req, res) => {
  const ticket = await agentService.resolveTicket(req.companyId, req.params.ticketId, req.userId);

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:status:changed', {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      status: ticket.status,
      agentId: req.userId,
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Ticket resolved');
});

/**
 * POST /api/v1/agent/tickets/:ticketId/close
 */
const closeTicket = asyncHandler(async (req, res) => {
  const ticket = await agentService.closeTicket(req.companyId, req.params.ticketId, req.userId);

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('ticket:status:changed', {
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      status: ticket.status,
      agentId: req.userId,
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { ticket }, 'Ticket closed');
});

/**
 * GET /api/v1/agent/tickets
 */
const listTickets = asyncHandler(async (req, res) => {
  const result = await agentService.getAgentTickets(req.companyId, req.userId, req.query);
  sendSuccess(res, result);
});

/**
 * GET /api/v1/agent/tickets/:ticketId
 */
const getTicket = asyncHandler(async (req, res) => {
  const ticket = await agentService.getAgentTicketById(req.companyId, req.params.ticketId, req.userId);
  sendSuccess(res, { ticket });
});

/**
 * GET /api/v1/agent/tickets/:ticketId/messages
 * Load the chat conversation linked to this ticket
 */
const getTicketMessages = asyncHandler(async (req, res) => {
  const data = await agentService.getTicketMessages(req.companyId, req.params.ticketId, req.userId);
  sendSuccess(res, data);
});

/**
 * GET /api/v1/agent/dashboard/overview
 */
const getDashboard = asyncHandler(async (req, res) => {
  const dashboard = await agentService.getAgentDashboard(req.companyId, req.userId, req.query);
  sendSuccess(res, { dashboard });
});

export {
  login,
  getProfile,
  updateProfile,
  claimTicket,
  replyToTicket,
  replyMediaToTicket,
  resolveTicket,
  closeTicket,
  listTickets,
  getTicket,
  getTicketMessages,
  getDashboard,
};
