import { EventLog, ChatSession, Ticket } from '../models/index.js';
import { TICKET_STATUS, EVENT_TYPES } from '../constants/index.js';

/**
 * Get admin overview analytics
 */
const getOverview = async (companyId, { from, to } = {}) => {
  const dateFilter = {};
  if (from) dateFilter.$gte = new Date(from);
  if (to) dateFilter.$lte = new Date(to);
  const hasDateFilter = Object.keys(dateFilter).length > 0;

  // Base filters
  const sessionFilter = { companyId };
  const ticketFilter = { companyId };
  if (hasDateFilter) {
    sessionFilter.createdAt = dateFilter;
    ticketFilter.createdAt = dateFilter;
  }

  // KPIs - run in parallel
  const [
    totalSessions,  
    activeSessions,
    totalTickets,
    openTickets,
    inProgressTickets,
    resolvedTickets,
  ] = await Promise.all([
    ChatSession.countDocuments(sessionFilter),
    ChatSession.countDocuments({ ...sessionFilter, status: 'active' }),
    Ticket.countDocuments(ticketFilter),
    Ticket.countDocuments({ ...ticketFilter, status: TICKET_STATUS.OPEN }),
    Ticket.countDocuments({ ...ticketFilter, status: TICKET_STATUS.IN_PROGRESS }),
    Ticket.countDocuments({ ...ticketFilter, status: TICKET_STATUS.RESOLVED }),
  ]);

  // Average first response time (in minutes)
  const avgFirstResponseAgg = await Ticket.aggregate([
    {
      $match: {
        companyId,
        firstResponseAt: { $ne: null },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      },
    },
    {
      $project: {
        responseTime: { $subtract: ['$firstResponseAt', '$createdAt'] },
      },
    },
    {
      $group: {
        _id: null,
        avgTime: { $avg: '$responseTime' },
      },
    },
  ]);
  const avgFirstResponseTime = avgFirstResponseAgg[0]
    ? Math.round(avgFirstResponseAgg[0].avgTime / 60000)
    : 0;

  // Average resolution time (in minutes)
  const avgResolutionAgg = await Ticket.aggregate([
    {
      $match: {
        companyId,
        resolvedAt: { $ne: null },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      },
    },
    {
      $project: {
        resolutionTime: { $subtract: ['$resolvedAt', '$createdAt'] },
      },
    },
    {
      $group: {
        _id: null,
        avgTime: { $avg: '$resolutionTime' },
      },
    },
  ]);
  const avgResolutionTime = avgResolutionAgg[0]
    ? Math.round(avgResolutionAgg[0].avgTime / 60000)
    : 0;

  // Heatmap: per-day counts for last 365 days
  const heatmapStart = new Date();
  heatmapStart.setDate(heatmapStart.getDate() - 365);

  const [chatHeatmap, ticketHeatmap] = await Promise.all([
    EventLog.aggregate([
      {
        $match: {
          companyId,
          eventType: EVENT_TYPES.CHAT_SESSION_CREATED,
          timestamp: { $gte: heatmapStart },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$timestamp' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    EventLog.aggregate([
      {
        $match: {
          companyId,
          eventType: EVENT_TYPES.TICKET_CREATED,
          timestamp: { $gte: heatmapStart },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$timestamp' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  // Top categories
  const topCategories = await Ticket.aggregate([
    { $match: ticketFilter },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 10 },
  ]);

  // Top channels
  const topChannels = await ChatSession.aggregate([
    { $match: sessionFilter },
    { $group: { _id: '$channel', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  // Top intents (from event logs)
  const topIntents = await EventLog.aggregate([
    {
      $match: {
        companyId,
        eventType: EVENT_TYPES.CHAT_MESSAGE,
        'metadata.intent': { $ne: null },
        ...(hasDateFilter ? { timestamp: dateFilter } : {}),
      },
    },
    { $group: { _id: '$metadata.intent', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 10 },
  ]);

  // Top agents by resolved tickets
  const topAgents = await Ticket.aggregate([
    {
      $match: {
        companyId,
        status: TICKET_STATUS.RESOLVED,
        assignedTo: { $ne: null },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      },
    },
    {
      $group: {
        _id: '$assignedTo',
        resolvedCount: { $sum: 1 },
      },
    },
    { $sort: { resolvedCount: -1 } },
    { $limit: 10 },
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
        resolvedCount: 1,
      },
    },
  ]);

  return {
    kpis: {
      totalSessions,
      activeSessions,
      totalTickets,
      openTickets,
      inProgressTickets,
      resolvedTickets,
      avgFirstResponseTime,
      avgResolutionTime,
    },
    heatmap: {
      chats: chatHeatmap.map((h) => ({ date: h._id, count: h.count })),
      tickets: ticketHeatmap.map((h) => ({ date: h._id, count: h.count })),
    },
    topCategories: topCategories.map((c) => ({ category: c._id, count: c.count })),
    topChannels: topChannels.map((c) => ({ channel: c._id, count: c.count })),
    topIntents: topIntents.map((i) => ({ intent: i._id, count: i.count })),
    topAgents,
  };
};

export { getOverview };
