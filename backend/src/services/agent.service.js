import mongoose from 'mongoose';
import { Ticket, User, ChatSession, Company, TicketFeedback } from '../models/index.js';
import { getIO } from '../sockets/index.js';
import { logEvent } from './eventLog.service.js';
import { TICKET_STATUS, TICKET_PRIORITY, EVENT_TYPES, ROLES, CHANNELS } from '../constants/index.js';
import ApiError from '../utils/ApiError.js';
import telegramService from './telegram.service.js';
import config from '../config/index.js';

/**
 * Atomic ticket claim — only succeeds if ticket is unassigned and open
 */
const claimTicket = async (companyId, ticketId, agentId) => {
  const ticket = await Ticket.findOneAndUpdate(
    {
      _id: ticketId,
      companyId,
      assignedTo: null,
      status: TICKET_STATUS.OPEN,
    },
    {
      $set: {
        assignedTo: agentId,
        status: TICKET_STATUS.IN_PROGRESS,
      },
    },
    { new: true }
  )
    .populate('userId', 'name email phone')
    .populate('assignedTo', 'name email');

  if (!ticket) {
    // Determine why it failed
    const existing = await Ticket.findOne({ _id: ticketId, companyId });
    if (!existing) throw ApiError.notFound('Ticket not found');
    if (existing.assignedTo) throw ApiError.conflict('Ticket is already assigned to another agent');
    if (existing.status !== TICKET_STATUS.OPEN) throw ApiError.conflict(`Ticket status is '${existing.status}', cannot claim`);
    throw ApiError.conflict('Ticket cannot be claimed');
  }

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.TICKET_CLAIMED,
    entityType: 'ticket',
    entityId: ticket._id,
    metadata: { agentId, ticketNumber: ticket.ticketNumber },
  });

  return ticket;
};

/**
 * Agent reply to an assigned ticket — also pushes to the linked ChatSession
 * so the message reaches the customer's channel (Telegram, webchat, etc.)
 */
const agentReplyToTicket = async (companyId, ticketId, agentId, content, media = null) => {
  const ticket = await Ticket.findOne({ _id: ticketId, companyId, assignedTo: agentId });
  if (!ticket) throw ApiError.forbidden('You can only reply to tickets assigned to you');

  ticket.agentNotes.push({
    agentId,
    content,
    createdAt: new Date(),
  });

  if (!ticket.firstResponseAt) {
    ticket.firstResponseAt = new Date();
  }

  if (ticket.status === TICKET_STATUS.OPEN) {
    ticket.status = TICKET_STATUS.IN_PROGRESS;
  }

  await ticket.save();

  // Also push message to the linked ChatSession so it reaches the customer
  let session = null;
  if (ticket.context?.sessionId) {
    session = await ChatSession.findOne({ companyId, sessionId: ticket.context.sessionId });
    if (session) {
      if (!session.isAgentHandling) {
        session.isAgentHandling = true;
        session.assignedAgent = agentId;
      }
      if (session.status !== 'active') {
        session.status = 'active';
        session.endedAt = null;
      }
      const msg = {
        role: 'agent',
        content,
        timestamp: new Date(),
        meta: { agentId, fromTicket: ticketId },
      };

      if (media) {
        msg.mediaUrl = media.url;
        msg.mediaType = media.type;
        msg.fileName = media.fileName;
        msg.fileSize = media.fileSize;
        msg.mimeType = media.mimeType;
      }

      session.messages.push(msg);
      session.messageCount += 1;
      session.lastActivity = new Date();
      await session.save();

      // IF channel is telegram, send to user
      if (session.channel === CHANNELS.TELEGRAM) {
        const company = await Company.findById(companyId);
        const botToken = company.channelsConfig?.telegram?.botToken || config.telegram.botToken;
        const user = await User.findById(session.userId);

        if (user?.telegramChatId && botToken) {
          if (media) {
            await telegramService.sendMedia(botToken, user.telegramChatId, media.url, content, media.type);
          } else {
            await telegramService.sendMessage(botToken, user.telegramChatId, content);
          }
        }
      }
    }
  }

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.AGENT_REPLIED,
    entityType: 'ticket',
    entityId: ticket._id,
    metadata: { agentId, message: content.substring(0, 200) },
  });

  return { ticket, session };
};

/**
 * Get the chat messages for a ticket by loading the linked ChatSession
 */
const getTicketMessages = async (companyId, ticketId, agentId) => {
  const ticket = await Ticket.findOne({ _id: ticketId, companyId, assignedTo: agentId });
  if (!ticket) throw ApiError.notFound('Ticket not found or not assigned to you');

  if (!ticket.context?.sessionId) {
    return { messages: [], sessionId: null };
  }

  const session = await ChatSession.findOne({
    companyId,
    sessionId: ticket.context.sessionId,
  }).populate('userId', 'name email');

  if (!session) {
    return { messages: [], sessionId: ticket.context.sessionId };
  }

  return {
    messages: session.messages,
    sessionId: session.sessionId,
    channel: session.channel,
    customer: session.userId,
    status: session.status,
    isAgentHandling: session.isAgentHandling,
  };
};

/**
 * Resolve a ticket assigned to agent
 */
const resolveTicket = async (companyId, ticketId, agentId) => {
  const ticket = await Ticket.findOne({ _id: ticketId, companyId, assignedTo: agentId });
  if (!ticket) throw ApiError.forbidden('You can only resolve tickets assigned to you');

  if (ticket.status === TICKET_STATUS.RESOLVED || ticket.status === TICKET_STATUS.CLOSED) {
    throw ApiError.badRequest(`Ticket is already ${ticket.status}`);
  }

  ticket.status = TICKET_STATUS.RESOLVED;
  if (!ticket.resolvedAt) ticket.resolvedAt = new Date();
  await ticket.save();

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.TICKET_RESOLVED,
    entityType: 'ticket',
    entityId: ticket._id,
    metadata: { agentId, ticketNumber: ticket.ticketNumber },
  });

  // Prompt the user for feedback now that the ticket is resolved
  await sendFeedbackPromptToCustomer(ticket, companyId);

  return ticket;
};

/**
 * Close a ticket assigned to agent
 */
const closeTicket = async (companyId, ticketId, agentId) => {
  const ticket = await Ticket.findOne({ _id: ticketId, companyId, assignedTo: agentId });
  if (!ticket) throw ApiError.forbidden('You can only close tickets assigned to you');

  if (ticket.status === TICKET_STATUS.CLOSED) {
    throw ApiError.badRequest('Ticket is already closed');
  }

  ticket.status = TICKET_STATUS.CLOSED;
  if (!ticket.resolvedAt) ticket.resolvedAt = new Date();
  await ticket.save();

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.TICKET_CLOSED,
    entityType: 'ticket',
    entityId: ticket._id,
    metadata: { agentId, ticketNumber: ticket.ticketNumber },
  });

  // Prompt the user for feedback now that the ticket is closed
  await sendFeedbackPromptToCustomer(ticket, companyId);

  return ticket;
};

/**
 * Triggers a feedback prompt to the customer across Telegram or Webchat
 */
const sendFeedbackPromptToCustomer = async (ticket, companyId) => {
  if (!ticket.context?.sessionId) return;
  const session = await ChatSession.findOne({ sessionId: ticket.context.sessionId });
  if (!session) return;
  const company = await Company.findById(companyId);
  if (!company) return;

  const promptText = `Your ticket #${ticket.ticketNumber} has been resolved.\nPlease rate your support experience from 1 to 5.`;

  if (session.channel === CHANNELS.TELEGRAM) {
    const customer = await User.findById(session.userId);
    if (!customer?.telegramChatId) return;

    const botToken = company.channelsConfig?.telegram?.botToken || config.telegram.botToken;
    const axios = (await import('axios')).default;
    try {
      await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        chat_id: customer.telegramChatId,
        text: promptText,
        reply_markup: {
          inline_keyboard: [
            [
              { text: '1 ⭐', callback_data: `feedback:${ticket._id}:1` },
              { text: '2 ⭐', callback_data: `feedback:${ticket._id}:2` },
              { text: '3 ⭐', callback_data: `feedback:${ticket._id}:3` },
              { text: '4 ⭐', callback_data: `feedback:${ticket._id}:4` },
              { text: '5 ⭐', callback_data: `feedback:${ticket._id}:5` },
            ]
          ]
        }
      });
    } catch (err) {
      console.error('Telegram feedback prompt error:', err.response?.data || err.message);
    }
  }

  if (session.channel === CHANNELS.WEB) {
    try {
      const io = getIO();
      // Notify webchat customers via socket
      io.of('/webchat').to(`session:${session.sessionId}`).emit('chat:message', {
        sessionId: session.sessionId,
        message: {
          role: 'system',
          content: promptText,
          timestamp: new Date(),
          meta: { 
            type: 'feedback_request', 
            ticketId: ticket._id 
          },
        },
      });
    } catch (err) {
      console.error('Webchat feedback socket error:', err.message);
    }
  }
};

/**
 * List tickets for an agent (assigned or unassigned queue)
 */
const getAgentTickets = async (companyId, agentId, filters = {}) => {
  const { page = 1, limit = 20, status, priority, category, queue } = filters;

  const query = { companyId };

  if (queue === 'unassigned') {
    // Show open unassigned tickets for claiming
    query.assignedTo = null;
    query.status = TICKET_STATUS.OPEN;
  } else {
    query.assignedTo = agentId;
  }

  if (status && queue !== 'unassigned') query.status = status;
  if (priority) query.priority = priority;
  if (category) query.category = category;

  console.log('[AgentTickets] query:', JSON.stringify(query), 'filters:', JSON.stringify(filters));
  const total = await Ticket.countDocuments(query);
  console.log('[AgentTickets] total found:', total);
  const tickets = await Ticket.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('userId', 'name email')
    .populate('assignedTo', 'name email');

  return {
    tickets,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

/**
 * Get single ticket detail (must be assigned to agent)
 */
const getAgentTicketById = async (companyId, ticketId, agentId) => {
  const ticket = await Ticket.findOne({ _id: ticketId, companyId, assignedTo: agentId })
    .populate('userId', 'name email phone')
    .populate('assignedTo', 'name email')
    .populate('agentNotes.agentId', 'name email');

  if (!ticket) throw ApiError.notFound('Ticket not found or not assigned to you');
  return ticket;
};

/**
 * Update agent's own profile (name, phone, profileImage, password)
 */
const updateAgentProfile = async (agentId, updateData) => {
  const user = await User.findById(agentId);
  if (!user) throw ApiError.notFound('User not found');

  if (updateData.name !== undefined) user.name = updateData.name;
  if (updateData.phone !== undefined) user.phone = updateData.phone;
  if (updateData.profileImage !== undefined) user.profileImage = updateData.profileImage;
  if (updateData.password) user.passwordHash = updateData.password; // pre-save hook hashes it

  await user.save();
  return user.toJSON();
};

/**
 * Agent dashboard overview — agent-scoped analytics using aggregation pipelines
 */
const getAgentDashboard = async (companyId, agentId, { from, to } = {}) => {
  const dateFilter = {};
  if (from) dateFilter.$gte = new Date(from);
  if (to) dateFilter.$lte = new Date(to);
  const hasDateFilter = Object.keys(dateFilter).length > 0;

  const baseMatch = { companyId: new mongoose.Types.ObjectId(companyId), assignedTo: new mongoose.Types.ObjectId(agentId) };
  if (hasDateFilter) baseMatch.createdAt = dateFilter;

  // KPIs — parallel queries
  const [
    flaggedTicketsCount,
    runningTicketsCount,
    pendingTicketsCount,
    resolvedTicketsCount,
    closedTicketsCount,
    totalAssigned,
    avgFirstResponseAgg,
    avgResolutionAgg,
  ] = await Promise.all([
    Ticket.countDocuments({
      ...baseMatch,
      priority: { $in: [TICKET_PRIORITY.URGENT, TICKET_PRIORITY.HIGH] },
      status: { $nin: [TICKET_STATUS.CLOSED] },
    }),
    Ticket.countDocuments({ ...baseMatch, status: TICKET_STATUS.IN_PROGRESS }),
    Ticket.countDocuments({ ...baseMatch, status: TICKET_STATUS.OPEN }),
    Ticket.countDocuments({ ...baseMatch, status: TICKET_STATUS.RESOLVED }),
    Ticket.countDocuments({ ...baseMatch, status: TICKET_STATUS.CLOSED }),
    Ticket.countDocuments(baseMatch),
    Ticket.aggregate([
      { $match: { ...baseMatch, firstResponseAt: { $ne: null } } },
      { $project: { responseTime: { $subtract: ['$firstResponseAt', '$createdAt'] } } },
      { $group: { _id: null, avgTime: { $avg: '$responseTime' } } },
    ]),
    Ticket.aggregate([
      { $match: { ...baseMatch, resolvedAt: { $ne: null } } },
      { $project: { resolutionTime: { $subtract: ['$resolvedAt', '$createdAt'] } } },
      { $group: { _id: null, avgTime: { $avg: '$resolutionTime' } } },
    ]),
  ]);

  const avgFirstResponseTime = avgFirstResponseAgg[0]
    ? Math.round(avgFirstResponseAgg[0].avgTime / 60000)
    : 0;
  const avgResolutionTime = avgResolutionAgg[0]
    ? Math.round(avgResolutionAgg[0].avgTime / 60000)
    : 0;

  // Time series — tickets assigned per day + resolved per day
  const timeSeriesStart = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const timeSeriesMatch = {
    companyId: new mongoose.Types.ObjectId(companyId),
    assignedTo: new mongoose.Types.ObjectId(agentId),
    createdAt: { $gte: timeSeriesStart },
  };
  if (to) timeSeriesMatch.createdAt.$lte = new Date(to);

  const [assignedPerDay, resolvedPerDay] = await Promise.all([
    Ticket.aggregate([
      { $match: timeSeriesMatch },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Ticket.aggregate([
      { $match: { ...timeSeriesMatch, resolvedAt: { $ne: null } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$resolvedAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  // Channel distribution
  const channelDistribution = await Ticket.aggregate([
    { $match: baseMatch },
    { $group: { _id: '$channel', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  const channelTotal = channelDistribution.reduce((sum, c) => sum + c.count, 0) || 1;

  // Agent profile
  const profile = await User.findById(agentId).select('name email phone profileImage role lastLogin');

  // Query actual Real CSAT & Analytics from TicketFeedback
  const feedbackAgg = await TicketFeedback.aggregate([
    { $match: { companyId: new mongoose.Types.ObjectId(companyId), agentId: new mongoose.Types.ObjectId(agentId) } },
    {
      $group: {
        _id: null,
        totalRatings: { $sum: 1 },
        avgRating: { $avg: '$rating' },
        satisfiedCount: {
          $sum: { $cond: [{ $gte: ['$rating', 4] }, 1, 0] }
        },
        count1Star: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
        count2Star: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
        count3Star: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
        count4Star: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
        count5Star: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } }
      }
    }
  ]);

  const feedbackData = feedbackAgg[0] || {
    totalRatings: 0,
    avgRating: 0,
    satisfiedCount: 0,
    count1Star: 0, count2Star: 0, count3Star: 0, count4Star: 0, count5Star: 0
  };

  const avgFeedbackValue = Math.round(feedbackData.avgRating * 10) / 10;
  const csatPercentage = feedbackData.totalRatings > 0 
    ? Math.round((feedbackData.satisfiedCount / feedbackData.totalRatings) * 100)
    : 0;

  const goalTarget = 500;
  const goalPercentage = Math.round((resolvedTicketsCount / goalTarget) * 100);

  // Format avg times as strings like the UI expects, or keep them as numbers
  // avgFirstResponseTime is currently in minutes. Let's convert to seconds for display
  const avgFirstResponseMs = avgFirstResponseAgg[0] ? avgFirstResponseAgg[0].avgTime : 0;
  const avgFirstResponseSec = Math.round(avgFirstResponseMs / 1000);
  
  const avgResolutionMs = avgResolutionAgg[0] ? avgResolutionAgg[0].avgTime : 0;
  const avgResMinutes = Math.floor(avgResolutionMs / 60000);
  const avgResSeconds = Math.floor((avgResolutionMs % 60000) / 1000);
  const formattedAvgDuration = `${avgResMinutes}:${avgResSeconds < 10 ? '0' : ''}${avgResSeconds}s`;

  return {
    kpis: {
      flaggedTicketsCount,
      runningTicketsCount,
      pendingTicketsCount,
      avgFirstResponseTime,
      avgResolutionTime,
    },
    uiKpis: {
      flaggedTickets: flaggedTicketsCount,
      pendingTickets: pendingTicketsCount,
      avgLateReplySec: avgFirstResponseSec,
      avgLateReplyString: `${avgFirstResponseSec}s`,
      avgCallDurationString: formattedAvgDuration,
      goalTickets: {
        total: goalTarget,
        current: resolvedTicketsCount,
        percentageCompleted: goalPercentage > 100 ? 100 : goalPercentage
      },
      avgFeedback: avgFeedbackValue,
      csatScore: csatPercentage // Standardized renamed per requirements
    },
    feedbackStats: {
      totalRatings: feedbackData.totalRatings,
      avgRating: avgFeedbackValue,
      csat: csatPercentage,
      ratingBreakdown: {
        "1": feedbackData.count1Star,
        "2": feedbackData.count2Star,
        "3": feedbackData.count3Star,
        "4": feedbackData.count4Star,
        "5": feedbackData.count5Star
      }
    },
    tasks: {
      assignedTicketsCount: totalAssigned,
      openTicketsCount: pendingTicketsCount,
      inProgressTicketsCount: runningTicketsCount,
      resolvedTicketsCount,
      closedTicketsCount,
      lastActivityAt: profile?.lastLogin || null,
    },
    timeSeries: {
      assignedPerDay: assignedPerDay.map((d) => ({ date: d._id, count: d.count })),
      resolvedPerDay: resolvedPerDay.map((d) => ({ date: d._id, count: d.count })),
    },
    channelDistribution: channelDistribution.map((c) => ({
      channel: c._id,
      count: c.count,
      percentage: Math.round((c.count / channelTotal) * 100),
    })),
    profile,
  };
};

/**
 * Agents overview for managers — per-agent performance metrics
 */
const getAgentsOverview = async (companyId, { from, to } = {}) => {
  const dateFilter = {};
  if (from) dateFilter.$gte = new Date(from);
  if (to) dateFilter.$lte = new Date(to);
  const hasDateFilter = Object.keys(dateFilter).length > 0;

  const ticketMatch = { companyId: new mongoose.Types.ObjectId(companyId), assignedTo: { $ne: null } };
  if (hasDateFilter) ticketMatch.createdAt = dateFilter;

  // Single aggregation: group by assignedTo, compute counts + performance
  const agentStats = await Ticket.aggregate([
    { $match: ticketMatch },
    {
      $group: {
        _id: '$assignedTo',
        totalAssigned: { $sum: 1 },
        openCount: { $sum: { $cond: [{ $eq: ['$status', TICKET_STATUS.OPEN] }, 1, 0] } },
        inProgressCount: { $sum: { $cond: [{ $eq: ['$status', TICKET_STATUS.IN_PROGRESS] }, 1, 0] } },
        resolvedCount: { $sum: { $cond: [{ $eq: ['$status', TICKET_STATUS.RESOLVED] }, 1, 0] } },
        closedCount: { $sum: { $cond: [{ $eq: ['$status', TICKET_STATUS.CLOSED] }, 1, 0] } },
        avgFirstResponse: {
          $avg: {
            $cond: [
              { $ne: ['$firstResponseAt', null] },
              { $subtract: ['$firstResponseAt', '$createdAt'] },
              null,
            ],
          },
        },
        avgResolution: {
          $avg: {
            $cond: [
              { $ne: ['$resolvedAt', null] },
              { $subtract: ['$resolvedAt', '$createdAt'] },
              null,
            ],
          },
        },
        categories: { $push: '$category' },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'agent',
      },
    },
    { $unwind: '$agent' },
    {
      $project: {
        agentId: '$_id',
        name: '$agent.name',
        email: '$agent.email',
        profileImage: '$agent.profileImage',
        tasks: {
          assigned: '$totalAssigned',
          open: '$openCount',
          inProgress: '$inProgressCount',
          resolved: '$resolvedCount',
          closed: '$closedCount',
        },
        performance: {
          avgFirstResponseTime: {
            $cond: [
              { $ne: ['$avgFirstResponse', null] },
              { $round: [{ $divide: ['$avgFirstResponse', 60000] }, 0] },
              0,
            ],
          },
          avgResolutionTime: {
            $cond: [
              { $ne: ['$avgResolution', null] },
              { $round: [{ $divide: ['$avgResolution', 60000] }, 0] },
              0,
            ],
          },
        },
        categories: 1,
      },
    },
    { $sort: { 'tasks.resolved': -1 } },
  ]);

  // Compute topCategories per agent from the categories array
  return agentStats.map((agent) => {
    const catCounts = {};
    (agent.categories || []).forEach((c) => {
      catCounts[c] = (catCounts[c] || 0) + 1;
    });
    const topCategories = Object.entries(catCounts)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      agentId: agent.agentId,
      name: agent.name,
      email: agent.email,
      profileImage: agent.profileImage,
      tasks: agent.tasks,
      performance: agent.performance,
      topCategories,
    };
  });
};

export {
  claimTicket,
  agentReplyToTicket,
  resolveTicket,
  closeTicket,
  getAgentTickets,
  getAgentTicketById,
  getTicketMessages,
  updateAgentProfile,
  getAgentDashboard,
  getAgentsOverview,
};
