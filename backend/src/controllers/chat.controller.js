import path from 'path';
import * as chatService from '../services/chat.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { getIO } from '../sockets/index.js';
import ApiError from '../utils/ApiError.js';

/**
 * POST /api/v1/chat/sessions
 * Customer creates a new chat session
 */
const createSession = asyncHandler(async (req, res) => {
  const { channel = 'web' } = req.body;
  const session = await chatService.createSession(req.companyId, req.userId, channel);
  sendSuccess(res, { session }, 'Chat session created', 201);
});

/**
 * POST /api/v1/chat/sessions/:sessionId/messages
 * Customer sends a message -> AI pipeline
 */
const sendMessage = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const { content } = req.body;

  const result = await chatService.processMessage(req.companyId, sessionId, content, 'web');

  // Emit realtime events
  try {
    const io = getIO();

    // Emit to webchat namespace for the customer
    io.of('/webchat').to(`session:${sessionId}`).emit('chat:message', {
      sessionId,
      message: {
        role: 'assistant',
        content: result.aiResponse.answer,
        timestamp: new Date(),
      },
    });

    // If ticket was created, notify admin namespace
    if (result.ticket) {
      io.of('/admin').to(`company:${req.companyId}`).emit('ticket:new', {
        ticket: result.ticket,
        sessionId,
      });
    }

    // Emit session update to admin
    io.of('/admin').to(`company:${req.companyId}`).emit('chat:sessionUpdated', {
      sessionId,
      status: result.session.status,
      messageCount: result.session.messageCount,
      lastActivity: result.session.lastActivity,
    });
  } catch (socketErr) {
    console.error('Socket emit error:', socketErr.message);
  }

  sendSuccess(res, {
    message: {
      role: 'assistant',
      content: result.aiResponse.answer,
    },
    intent: result.aiResponse.detectedIntent,
    confidence: result.aiResponse.confidence,
    escalated: result.escalated,
    ticketNumber: result.ticket?.ticketNumber || null,
  });
});

/**
 * POST /api/v1/chat/sessions/:sessionId/media
 * Customer sends a media file (image, video, audio, file)
 */
const sendMediaMessage = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  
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

  // We reuse processMessage but with media info
  // For simplicity, let's just push it to the session directly here and then call processMessage for AI to see it
  const result = await chatService.processMessage(
    req.companyId, 
    sessionId, 
    `[Sent a ${mediaType}: ${req.file.originalname}]`, // Placeholder text for AI context
    'web'
  );

  // Overwrite the last user message in the session with the media info
  const session = result.session;
  const lastUserMsg = session.messages.reverse().find(m => m.role === 'user');
  if (lastUserMsg) {
    lastUserMsg.mediaUrl = media.url;
    lastUserMsg.mediaType = media.type;
    lastUserMsg.fileName = media.fileName;
    lastUserMsg.fileSize = media.fileSize;
    lastUserMsg.mimeType = media.mimeType;
  }
  await session.save();

  // Emit realtime events
  try {
    const io = getIO();
    io.of('/webchat').to(`session:${sessionId}`).emit('chat:message', {
      sessionId,
      message: {
        role: 'user',
        ...media,
        timestamp: new Date(),
      },
    });

    io.of('/webchat').to(`session:${sessionId}`).emit('chat:message', {
      sessionId,
      message: {
        role: 'assistant',
        content: result.aiResponse.answer,
        timestamp: new Date(),
      },
    });
  } catch (socketErr) {
    console.error('Socket emit error:', socketErr.message);
  }

  sendSuccess(res, {
    session,
    aiResponse: result.aiResponse,
  });
});

/**
 * GET /api/v1/chat/sessions/my
 * Customer gets their own sessions
 */
const getMySessions = asyncHandler(async (req, res) => {
  const { page, limit, status } = req.query;
  const result = await chatService.getUserSessions(req.companyId, req.userId, {
    page: parseInt(page) || 1,
    limit: parseInt(limit) || 20,
    status,
  });
  sendSuccess(res, result);
});

/**
 * POST /api/v1/chat/sessions/:sessionId/close
 * Customer closes their session
 */
const closeSession = asyncHandler(async (req, res) => {
  const session = await chatService.closeSession(req.companyId, req.params.sessionId);

  try {
    const io = getIO();
    io.of('/admin').to(`company:${req.companyId}`).emit('chat:sessionUpdated', {
      sessionId: session.sessionId,
      status: 'closed',
    });
  } catch (socketErr) {
    console.error('Socket emit error:', socketErr.message);
  }

  sendSuccess(res, { session: { sessionId: session.sessionId, status: session.status } }, 'Session closed');
});

export { createSession, sendMessage, sendMediaMessage, getMySessions, closeSession };
