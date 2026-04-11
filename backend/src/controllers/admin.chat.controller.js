import axios from 'axios';
import * as chatService from '../services/chat.service.js';
import { ChatSession, User, Company } from '../models/index.js';
import { logEvent } from '../services/eventLog.service.js';
import { EVENT_TYPES, CHANNELS } from '../constants/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import config from '../config/index.js';
import { getIO } from '../sockets/index.js';

/**
 * GET /api/v1/admin/chat/sessions
 */
const listSessions = asyncHandler(async (req, res) => {
  const { page, limit, status, channel, userId } = req.query;
  const result = await chatService.getAdminSessions(req.companyId, {
    page: parseInt(page) || 1,
    limit: parseInt(limit) || 20,
    status,
    channel,
    userId,
  });
  sendSuccess(res, result);
});

/**
 * GET /api/v1/admin/chat/sessions/:sessionId
 */
const getSession = asyncHandler(async (req, res) => {
  const session = await chatService.getSessionById(req.companyId, req.params.sessionId);
  if (!session) {
    throw ApiError.notFound('Session not found');
  }
  sendSuccess(res, { session });
});

/**
 * DELETE /api/v1/admin/chat/sessions/:sessionId
 */
const deleteSession = asyncHandler(async (req, res) => {
  await chatService.deleteSession(req.companyId, req.params.sessionId);
  sendSuccess(res, null, 'Session deleted');
});

/**
 * POST /api/v1/admin/chat/sessions/:sessionId/takeover
 * Agent takes over a chat session from AI
 */
const takeoverSession = asyncHandler(async (req, res) => {
  const session = await ChatSession.findOne({
    companyId: req.companyId,
    sessionId: req.params.sessionId,
  });
  if (!session) {
    throw ApiError.notFound('Session not found');
  }

  // Reactivate closed session on takeover
  if (session.status !== 'active') {
    session.status = 'active';
    session.endedAt = null;
  }

  session.isAgentHandling = true;
  session.assignedAgent = req.user._id;
  session.messages.push({
    role: 'system',
    content: `Agent ${req.user.name} has taken over this conversation.`,
    timestamp: new Date(),
    meta: { agentId: req.user._id },
  });
  session.lastActivity = new Date();
  await session.save();

  await logEvent({
    companyId: req.companyId,
    eventType: EVENT_TYPES.AGENT_REPLIED,
    entityType: 'chat_session',
    entityId: session._id,
    metadata: { action: 'takeover', agentId: req.user._id },
  });

  // Notify customer via channel that an agent joined
  const company = await Company.findById(req.companyId);
  const customer = await User.findById(session.userId);

  if (session.channel === CHANNELS.TELEGRAM && customer?.telegramChatId) {
    const botToken = company?.channelsConfig?.telegram?.botToken || config.telegram.botToken;
    try {
      await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        chat_id: customer.telegramChatId,
        text: `🧑‍💼 Agent *${req.user.name}* has joined the conversation. You're now speaking with a human agent.`,
        parse_mode: 'Markdown',
      });
    } catch (err) {
      console.error('Telegram send error:', err.message);
    }
  }

  sendSuccess(res, { session }, 'Session taken over successfully');
});

/**
 * POST /api/v1/admin/chat/sessions/:sessionId/reply
 * Agent sends a message to the customer
 */
const agentReply = asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message || !message.trim()) {
    throw ApiError.badRequest('Message is required');
  }

  // Find session — allow closed sessions to be reactivated by agent reply
  let session = await ChatSession.findOne({
    companyId: req.companyId,
    sessionId: req.params.sessionId,
  });
  if (!session) {
    throw ApiError.notFound('Session not found');
  }

  // Reactivate closed session when agent replies
  if (session.status !== 'active') {
    session.status = 'active';
    session.endedAt = null;
  }

  // Auto-takeover if not already handling
  if (!session.isAgentHandling) {
    session.isAgentHandling = true;
    session.assignedAgent = req.user._id;
  }

  // Save agent message in session
  session.messages.push({
    role: 'agent',
    content: message.trim(),
    timestamp: new Date(),
    meta: { agentId: req.user._id, agentName: req.user.name },
  });
  session.messageCount += 1;
  session.lastActivity = new Date();
  await session.save();

  await logEvent({
    companyId: req.companyId,
    eventType: EVENT_TYPES.AGENT_REPLIED,
    entityType: 'chat_session',
    entityId: session._id,
    metadata: { agentId: req.user._id, message: message.substring(0, 200) },
  });

  // Send to customer via their channel
  const company = await Company.findById(req.companyId);
  const customer = await User.findById(session.userId);

  if (session.channel === CHANNELS.TELEGRAM && customer?.telegramChatId) {
    const botToken = company?.channelsConfig?.telegram?.botToken || config.telegram.botToken;
    try {
      await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        chat_id: customer.telegramChatId,
        text: message.trim(),
        parse_mode: 'Markdown',
      });
    } catch (err) {
      console.error('Telegram send error:', err.message);
    }
  }

  // Emit realtime event so admin dashboard sees it
  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('chat:agentReply', {
      sessionId: session.sessionId,
      agentId: req.user._id,
      message: message.trim(),
    });
  } catch (err) {
    console.error('Socket emit error:', err.message);
  }

  sendSuccess(res, { session }, 'Message sent');
});

/**
 * POST /api/v1/admin/chat/sessions/:sessionId/release
 * Agent releases session back to AI
 */
const releaseSession = asyncHandler(async (req, res) => {
  const session = await ChatSession.findOne({
    companyId: req.companyId,
    sessionId: req.params.sessionId,
  });
  if (!session) {
    throw ApiError.notFound('Session not found');
  }

  // Reactivate closed session on release
  if (session.status !== 'active') {
    session.status = 'active';
    session.endedAt = null;
  }

  session.isAgentHandling = false;
  session.assignedAgent = null;
  session.messages.push({
    role: 'system',
    content: `Agent ${req.user.name} has left the conversation. AI assistant is now handling.`,
    timestamp: new Date(),
  });
  session.lastActivity = new Date();
  await session.save();

  // Notify customer
  const company = await Company.findById(req.companyId);
  const customer = await User.findById(session.userId);

  if (session.channel === CHANNELS.TELEGRAM && customer?.telegramChatId) {
    const botToken = company?.channelsConfig?.telegram?.botToken || config.telegram.botToken;
    try {
      await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        chat_id: customer.telegramChatId,
        text: '🤖 You are now back with the AI assistant. How else can I help you?',
        parse_mode: 'Markdown',
      });
    } catch (err) {
      console.error('Telegram send error:', err.message);
    }
  }

  sendSuccess(res, { session }, 'Session released back to AI');
});

export { listSessions, getSession, deleteSession, takeoverSession, agentReply, releaseSession };
