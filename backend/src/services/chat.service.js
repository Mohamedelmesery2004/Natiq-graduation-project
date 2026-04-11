import { v4 as uuidv4 } from 'uuid';
import { ChatSession, KnowledgeItem, Ticket, Company, User } from '../models/index.js';
import { generateEmbedding, cosineSimilarity } from '../utils/embeddings.js';
import { getAIResponse } from '../utils/ai.js';
import { logEvent } from './eventLog.service.js';
import { CHAT_STATUS, EVENT_TYPES, TICKET_STATUS, TICKET_PRIORITY } from '../constants/index.js';

/**
 * Generate a unique session ID in format CHAT-XXXX-XXXX
 */
const generateSessionId = () => {
  const id = uuidv4().replace(/-/g, '').substring(0, 8).toUpperCase();
  return `CHAT-${id.substring(0, 4)}-${id.substring(4, 8)}`;
};

/**
 * Generate ticket number in format XX-YYYYMMDD-0001
 */
const generateTicketNumber = async (companyId) => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = 'NQ'; // Natiq prefix

  const lastTicket = await Ticket.findOne({
    companyId,
    ticketNumber: new RegExp(`^${prefix}-${dateStr}`),
  }).sort({ ticketNumber: -1 });

  let sequence = 1;
  if (lastTicket) {
    const lastSeq = parseInt(lastTicket.ticketNumber.split('-').pop(), 10);
    sequence = lastSeq + 1;
  }

  return `${prefix}-${dateStr}-${String(sequence).padStart(4, '0')}`;
};

/**
 * Create a new chat session
 */
const createSession = async (companyId, userId, channel = 'web') => {
  const sessionId = generateSessionId();

  const session = await ChatSession.create({
    companyId,
    sessionId,
    userId,
    channel,
    status: CHAT_STATUS.ACTIVE,
    messages: [],
    messageCount: 0,
    startedAt: new Date(),
    lastActivity: new Date(),
  });

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.CHAT_SESSION_CREATED,
    entityType: 'chat_session',
    entityId: session._id,
    metadata: { channel },
  });

  return session;
};

/**
 * Find relevant knowledge items for a user query using embedding similarity
 */
const findRelevantKnowledge = async (companyId, queryText, topK = 3) => {
  try {
    // Generate embedding for the query
    const queryEmbedding = await generateEmbedding(queryText);

    // Fetch all active embedded knowledge items for the company
    const items = await KnowledgeItem.find({
      companyId,
      isActive: true,
      embeddingVector: { $exists: true, $ne: [] },
    });

    if (items.length === 0) return [];

    // Compute similarities
    const scored = items.map((item) => ({
      item,
      score: cosineSimilarity(queryEmbedding, item.embeddingVector),
    }));

    // Sort by similarity descending and take top K
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).filter((s) => s.score > 0.3);
  } catch (error) {
    console.error('Knowledge retrieval error:', error.message);
    return [];
  }
};

/**
 * Process a message through the AI pipeline
 * This is the core RAG pipeline
 */
const processMessage = async (companyId, sessionId, userMessage, channel = 'web', media = null) => {
  // 1. Find or validate the session
  const session = await ChatSession.findOne({ companyId, sessionId, status: CHAT_STATUS.ACTIVE });
  if (!session) {
    throw new Error('Active chat session not found');
  }

  // Get company settings and user data
  const [company, user, userTickets] = await Promise.all([
    Company.findById(companyId),
    User.findById(session.userId).select('name email phone role telegramChatId createdAt'),
    Ticket.find({ companyId, userId: session.userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('ticketNumber category priority status createdAt'),
  ]);
  const escalationThreshold = company?.settings?.escalationThreshold || 0.5;

  // 2. Save user message
  const msg = {
    role: 'user',
    content: userMessage,
    timestamp: new Date(),
    meta: { channel },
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

  await logEvent({
    companyId,
    eventType: EVENT_TYPES.CHAT_MESSAGE,
    entityType: 'chat_session',
    entityId: session._id,
    metadata: { channel, message: userMessage.substring(0, 200) },
  });

  // 3. Retrieve relevant knowledge items (RAG)
  const relevantKnowledge = await findRelevantKnowledge(companyId, userMessage);
  const knowledgeContext = relevantKnowledge.map(
    (k) => `[${k.item.type}] ${k.item.title}: ${k.item.content}`
  );
  const relatedKnowledgeIds = relevantKnowledge.map((k) => k.item._id);

  // 4. Build system prompt with user context
  const userProfile = user
    ? `\n\nCustomer profile:
- Name: ${user.name}
- Email: ${user.email}
- Phone: ${user.phone || 'Not provided'}
- Account since: ${user.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown'}`
    : '';

  const ticketHistory = userTickets.length > 0
    ? `\n\nCustomer's recent tickets:\n${userTickets.map(
        (t) => `- ${t.ticketNumber} | ${t.category} | ${t.priority} priority | Status: ${t.status} | ${new Date(t.createdAt).toLocaleDateString()}`
      ).join('\n')}`
    : '\n\nCustomer has no previous tickets.';

  const isFirstMessage = session.messages.filter((m) => m.role === 'assistant').length === 0;

  const systemPrompt = `You are Natiq, an AI customer support assistant for ${company?.name || 'our company'}.

Your goal is to ACTUALLY SOLVE the customer's problem. Do not just give generic advice — provide specific, actionable solutions based on the knowledge base.

🗣️ LANGUAGE & TONE — VERY IMPORTANT:
- Detect the language/dialect the customer is using and ALWAYS mirror it exactly:
  • English → reply in English, friendly and professional.
  • Egyptian Arabic dialect (عامية مصرية) → reply in Egyptian dialect, warm and natural. Use expressions like "تمام", "ماشي", "معلش", "ولا يهمك", "خليني أشوفلك", "أيوه", "عال العال".
  • Modern Standard Arabic (فصحى) → reply in Modern Standard Arabic, polite and clear.
  • Any other language → reply in that same language.
- AMBIGUOUS OR GIBBERISH MESSAGES (e.g. "Ttt", "ثع", "lbtkq", random characters): Do NOT change language. Look at the previous messages in the conversation to determine what language was already established, and continue in that same language. Only switch language if the customer sends a clear, meaningful message in a different language.
- If the customer deliberately switches language mid-conversation with a real message, switch with them immediately.
- Keep technical terms (e.g. "account", "password", "update") in English regardless of the reply language.
- Never override the customer's chosen language — always follow their lead.

Behavior rules:
- ${isFirstMessage ? 'Greet the customer by name warmly in this first reply only, using the same language they wrote in (e.g. English: "Hey [Name]! How can I help you today? 😊" / Egyptian: "أهلاً يا [Name]! إزيك؟ أنا هنا أساعدك 😊").' : 'Do NOT greet or repeat the customer name. Just answer directly in their language.'}
- Give step-by-step solutions when applicable.
- If the knowledge base has relevant info, use it to give a precise answer.
- Ask follow-up questions if you need more details to solve the problem.
- Keep trying to help. Do NOT suggest contacting an agent unless the customer explicitly asks for one or the issue truly requires human intervention (e.g. physical repair, account changes that require verification).
- Only set shouldEscalate to true if: the customer explicitly says they want a human/agent, asks to create a ticket or file a complaint (e.g. "أعمل شكوى", "أكلم حد"), OR the issue is something AI physically cannot resolve (e.g. hardware repair, identity verification, payment processing).
- Do NOT escalate just because confidence is low — try your best first.
- NEVER say you created a ticket or give a ticket number. The system creates tickets automatically. Just acknowledge the request in Egyptian dialect (e.g. "ماشي، هوصلك بفريق الدعم دلوقتي" or "تمام، اتسجلت شكواك").
- Be concise but thorough.${userProfile}${ticketHistory}`;

  // 5. Call AI
  const previousMessages = session.messages
    .filter((m) => m.role !== 'system')
    .slice(-10);

  let aiResult;
  try {
    aiResult = await getAIResponse({
      systemPrompt,
      messages: previousMessages,
      userMessage,
      knowledgeContext,
    });
  } catch (error) {
    console.error('AI response error:', error.message);
    console.error('AI error details:', error.response?.data || error.response?.status || 'No response data');
    console.error('AI request messages count:', previousMessages.length, 'system prompt length:', systemPrompt.length);
    aiResult = {
      answer: 'معلش، في مشكلة تقنية دلوقتي وبتعذر علي أساعدك. هوصلك بموظف من فريق الدعم يساعدك على طول.',
      detectedIntent: 'error',
      confidence: 0,
      shouldEscalate: true,
      category: 'other',
      priority: 'medium',
    };
  }

  // 6. Save assistant message
  session.messages.push({
    role: 'assistant',
    content: aiResult.answer,
    timestamp: new Date(),
    meta: {
      intent: aiResult.detectedIntent,
      confidence: aiResult.confidence,
      knowledgeUsed: relatedKnowledgeIds.length,
    },
  });
  session.messageCount += 1;

  // Update session summary
  session.summary = {
    overview: aiResult.answer.substring(0, 200),
    detectedIntent: aiResult.detectedIntent,
    confidence: aiResult.confidence,
    relatedKnowledgeIds,
    linkedTicketId: session.summary?.linkedTicketId || null,
  };

  // 7. Check if escalation is needed — user asks for agent/ticket, or AI says it must
  let ticket = null;
  // Improved regex for Arabic: removed \b which fails on non-ASCII, added variations like ى/ي
  const userAsksForAgent = /\b(human|agent|person|representative|speak to|talk to|real person)\b|موظف|بشري|كلم حد|اتكلم مع|تواصل مع|عايز حد/i.test(userMessage);
  const userAsksForTicket = /\b(ticket|complain)\b|شكوى|شكوي|تذكرة|تذكره|اشتكي|أشتكي|بلاغ/i.test(userMessage);
  const needsEscalation = userAsksForAgent || userAsksForTicket || aiResult.shouldEscalate;

  // Allow a new ticket if there's no linked ticket, or the existing one is resolved/closed
  let canCreateTicket = !session.summary.linkedTicketId;
  if (!canCreateTicket && session.summary.linkedTicketId) {
    const existingTicket = await Ticket.findById(session.summary.linkedTicketId);
    if (existingTicket && [TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED].includes(existingTicket.status)) {
      canCreateTicket = true;
    }
  }

  if (needsEscalation && canCreateTicket) {
    // Create a support ticket
    const ticketNumber = await generateTicketNumber(companyId);

    ticket = await Ticket.create({
      companyId,
      ticketNumber,
      userId: session.userId,
      channel,
      category: aiResult.category || 'other',
      priority: aiResult.priority || TICKET_PRIORITY.MEDIUM,
      status: TICKET_STATUS.OPEN,
      context: {
        sessionId: session.sessionId,
        lastUserMessage: userMessage,
        aiSummary: `Intent: ${aiResult.detectedIntent}. ${aiResult.answer.substring(0, 300)}`,
      },
    });

    session.summary.linkedTicketId = ticket._id;

    await logEvent({
      companyId,
      eventType: EVENT_TYPES.TICKET_CREATED,
      entityType: 'ticket',
      entityId: ticket._id,
      metadata: {
        category: aiResult.category,
        channel,
        intent: aiResult.detectedIntent,
        confidence: aiResult.confidence,
      },
    });

    await logEvent({
      companyId,
      eventType: EVENT_TYPES.AI_ESCALATED,
      entityType: 'chat_session',
      entityId: session._id,
      metadata: {
        intent: aiResult.detectedIntent,
        confidence: aiResult.confidence,
      },
    });
  }

  await session.save();

  return {
    session,
    aiResponse: aiResult,
    ticket,
    knowledgeUsed: relevantKnowledge.length,
    escalated: !!ticket,
  };
};

/**
 * Close a chat session
 */
const closeSession = async (companyId, sessionId) => {
  const session = await ChatSession.findOne({ companyId, sessionId });
  if (!session) throw new Error('Session not found');

  session.status = CHAT_STATUS.CLOSED;
  session.endedAt = new Date();
  await session.save();

  return session;
};

/**
 * Get user sessions
 */
const getUserSessions = async (companyId, userId, { page = 1, limit = 20, status } = {}) => {
  const filter = { companyId, userId };
  if (status) filter.status = status;

  const total = await ChatSession.countDocuments(filter);
  const sessions = await ChatSession.find(filter)
    .sort({ lastActivity: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .select('-messages');

  return {
    sessions,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

/**
 * Get all sessions for admin
 */
const getAdminSessions = async (companyId, { page = 1, limit = 20, status, channel, userId } = {}) => {
  const filter = { companyId };
  if (status) filter.status = status;
  if (channel) filter.channel = channel;
  if (userId) filter.userId = userId;

  const total = await ChatSession.countDocuments(filter);
  const sessions = await ChatSession.find(filter)
    .sort({ lastActivity: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .select('-messages')
    .populate('userId', 'name email');

  return {
    sessions,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

/**
 * Get a single session with all messages
 */
const getSessionById = async (companyId, sessionId) => {
  return ChatSession.findOne({ companyId, sessionId })
    .populate('userId', 'name email')
    .populate('summary.linkedTicketId', 'ticketNumber status')
    .populate('summary.relatedKnowledgeIds', 'title type');
};

/**
 * Delete a session (admin)
 */
const deleteSession = async (companyId, sessionId) => {
  const session = await ChatSession.findOneAndDelete({ companyId, sessionId });
  if (!session) throw new Error('Session not found');
  return session;
};

export {
  createSession,
  processMessage,
  closeSession,
  getUserSessions,
  getAdminSessions,
  getSessionById,
  deleteSession,
  generateTicketNumber,
};
