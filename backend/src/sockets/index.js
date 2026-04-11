import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import axios from 'axios';
import { User, Ticket, ChatSession, Company } from '../models/index.js';
import { ROLES, CHANNELS } from '../constants/index.js';
import * as chatService from '../services/chat.service.js';
import * as agentService from '../services/agent.service.js';

let io;

/**
 * Initialize Socket.IO server with JWT authentication
 */
const initializeSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: config.cors.origin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // ==========================================
  // ADMIN NAMESPACE (/admin)
  // For agents, team leaders, managers
  // ==========================================
  const adminNamespace = io.of('/admin');

  adminNamespace.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, config.jwt.secret);
      const user = await User.findById(decoded.id).select('-passwordHash');

      if (!user || !user.isActive) {
        return next(new Error('User not found or inactive'));
      }

      // Only staff roles can connect to admin namespace
      const staffRoles = [
        ROLES.PLATFORM_SUPER_ADMIN,
        ROLES.COMPANY_MANAGER,
        ROLES.TEAM_LEADER,
        ROLES.AGENT,
      ];
      if (!staffRoles.includes(user.role)) {
        return next(new Error('Access denied: insufficient role'));
      }

      socket.user = user;
      socket.companyId = user.companyId?.toString();
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  adminNamespace.on('connection', (socket) => {
    console.log(`[Admin] ${socket.user.name} connected (${socket.user.role})`);

    // Join company room for receiving tenant-scoped events
    if (socket.companyId) {
      socket.join(`company:${socket.companyId}`);
    }

    // Super admin can listen to all companies
    if (socket.user.role === ROLES.PLATFORM_SUPER_ADMIN) {
      socket.join('superadmin');
    }

    // Auto-join agent-specific room for targeted events
    if (socket.user.role === ROLES.AGENT) {
      socket.join(`company:${socket.companyId}:agent:${socket.user._id}`);
    }

    // Agent can join specific ticket rooms
    socket.on('ticket:watch', (ticketId) => {
      socket.join(`ticket:${ticketId}`);
      socket.join(`company:${socket.companyId}:ticket:${ticketId}`);
    });

    socket.on('ticket:unwatch', (ticketId) => {
      socket.leave(`ticket:${ticketId}`);
      socket.leave(`company:${socket.companyId}:ticket:${ticketId}`);
    });

    // Agent typing indicator (optional)
    socket.on('agent:typing', ({ sessionId, isTyping }) => {
      io.of('/webchat').to(`session:${sessionId}`).emit('agent:typing', {
        agentName: socket.user.name,
        isTyping,
      });
    });

    // Real-time ticket message sending via socket
    socket.on('ticket:sendMessage', async ({ ticketId, content }) => {
      try {
        const { ticket, session } = await agentService.agentReplyToTicket(
          socket.companyId,
          ticketId,
          socket.user._id.toString(),
          content
        );

        const payload = {
          ticketId: ticket._id,
          ticketNumber: ticket.ticketNumber,
          sessionId: session?.sessionId || null,
          agentId: socket.user._id,
          agentName: socket.user.name,
          content,
          role: 'agent',
          createdAt: new Date(),
        };

        // Broadcast to ticket room + company room
        adminNamespace.to(`company:${socket.companyId}:ticket:${ticket._id}`).emit('ticket:message:new', payload);
        adminNamespace.to(`company:${socket.companyId}`).emit('ticket:message:new', payload);

        // Send to customer's channel
        if (session) {
          const customer = await User.findById(session.userId);
          const company = await Company.findById(socket.companyId);

          if (session.channel === CHANNELS.TELEGRAM && customer?.telegramChatId) {
            const botToken = company?.channelsConfig?.telegram?.botToken || config.telegram.botToken;
            try {
              await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                chat_id: customer.telegramChatId,
                text: content,
              });
            } catch (err) {
              console.error('Telegram send error:', err.response?.data || err.message);
            }
          }

          if (session.channel === CHANNELS.WEB) {
            io.of('/webchat').to(`session:${session.sessionId}`).emit('chat:message', {
              sessionId: session.sessionId,
              message: {
                role: 'agent',
                content,
                timestamp: new Date(),
                meta: { agentId: socket.user._id, agentName: socket.user.name },
              },
            });
          }
        }

        // Acknowledge success to the sender
        socket.emit('ticket:messageSent', { ticketId, content, createdAt: new Date() });
      } catch (err) {
        socket.emit('ticket:messageError', { ticketId, error: err.message });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Admin] ${socket.user.name} disconnected`);
    });
  });

  // ==========================================
  // WEBCHAT NAMESPACE (/webchat)
  // For customers using web chat
  // ==========================================
  const webchatNamespace = io.of('/webchat');

  webchatNamespace.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, config.jwt.secret);
      const user = await User.findById(decoded.id).select('-passwordHash');

      if (!user || !user.isActive) {
        return next(new Error('User not found or inactive'));
      }

      socket.user = user;
      socket.companyId = user.companyId?.toString();
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  webchatNamespace.on('connection', (socket) => {
    console.log(`[WebChat] ${socket.user.name} connected`);

    // Join session room when customer starts/resumes chat
    socket.on('session:join', (sessionId) => {
      socket.join(`session:${sessionId}`);
      console.log(`[WebChat] ${socket.user.name} joined session:${sessionId}`);
    });

    socket.on('session:leave', (sessionId) => {
      socket.leave(`session:${sessionId}`);
    });

    // Customer sends message via socket (alternative to REST)
    socket.on('chat:sendMessage', async ({ sessionId, content }) => {
      try {
        const result = await chatService.processMessage(
          socket.user.companyId,
          sessionId,
          content,
          'web'
        );

        // Send AI response back to customer
        socket.emit('chat:message', {
          sessionId,
          message: {
            role: 'assistant',
            content: result.aiResponse.answer,
            timestamp: new Date(),
            meta: {
              intent: result.aiResponse.detectedIntent,
              confidence: result.aiResponse.confidence,
            },
          },
          escalated: result.escalated,
          ticketNumber: result.ticket?.ticketNumber || null,
        });

        // Notify admin namespace if ticket was created
        if (result.ticket) {
          adminNamespace.to(`company:${socket.companyId}`).emit('ticket:new', {
            ticket: result.ticket,
            sessionId,
            channel: 'web',
          });
        }

        // Notify admin of session update
        adminNamespace.to(`company:${socket.companyId}`).emit('chat:sessionUpdated', {
          sessionId,
          messageCount: result.session.messageCount,
          lastActivity: result.session.lastActivity,
        });

        // If this session has a linked ticket, also emit to ticket room
        const linkedTicket = await Ticket.findOne({
          companyId: socket.companyId,
          'context.sessionId': sessionId,
        });
        if (linkedTicket) {
          adminNamespace
            .to(`company:${socket.companyId}:ticket:${linkedTicket._id}`)
            .emit('ticket:message:new', {
              ticketId: linkedTicket._id,
              ticketNumber: linkedTicket.ticketNumber,
              sessionId,
              userId: socket.user._id,
              userName: socket.user.name,
              message: content,
              role: 'user',
              channel: 'web',
              timestamp: new Date(),
            });
        }
      } catch (error) {
        socket.emit('chat:error', { message: error.message });
      }
    });

    // Customer typing indicator
    socket.on('customer:typing', ({ sessionId, isTyping }) => {
      adminNamespace.to(`company:${socket.companyId}`).emit('customer:typing', {
        sessionId,
        customerName: socket.user.name,
        isTyping,
      });
    });

    socket.on('disconnect', () => {
      console.log(`[WebChat] ${socket.user.name} disconnected`);
    });
  });

  console.log('Socket.IO initialized with /admin and /webchat namespaces');
  return io;
};

/**
 * Get the Socket.IO instance
 */
const getIO = () => {
  if (!io) {
    throw new Error('Socket.IO not initialized');
  }
  return io;
};

export { initializeSocket, getIO };
