import axios from 'axios';
import { Company, User, ChatSession, Ticket } from '../models/index.js';
import * as chatService from '../services/chat.service.js';
import telegramService from '../services/telegram.service.js';
import { logEvent } from '../services/eventLog.service.js';
import { ROLES, EVENT_TYPES, CHANNELS } from '../constants/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import config from '../config/index.js';
import { getIO } from '../sockets/index.js';

/**
 * Send a message via Telegram Bot API
 */
const sendTelegramMessage = async (botToken, chatId, text) => {
  try {
    console.log(`[TG Send] Sending message to chatId: ${chatId}, text length: ${text.length}`);
    const resp = await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    });
    console.log(`[TG Send] Success, message_id: ${resp.data?.result?.message_id}`);
  } catch (err) {
    console.error('Telegram send error:', err.response?.data || err.message);
    // Retry without Markdown if parsing fails
    try {
      await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        chat_id: chatId,
        text,
      });
      console.log('[TG Send] Retry without Markdown succeeded');
    } catch (retryErr) {
      console.error('Telegram send retry error:', retryErr.response?.data || retryErr.message);
    }
  }
};

/**
 * POST /api/v1/channels/telegram/webhook
 * Telegram Bot webhook handler
 */
const telegramWebhook = asyncHandler(async (req, res) => {
  const { message, callback_query } = req.body;
  
  // Determine company from webhook path or bot token
  const companySlug = req.query.companySlug || req.headers['x-company-slug'];
  if (!companySlug) {
    return res.status(200).json({ ok: true, error: 'No company slug provided' });
  }

  const company = await Company.findOne({ slug: companySlug, isActive: true });
  if (!company) {
    console.log(`[TG Webhook] Company not found for slug: ${companySlug}`);
    return res.status(200).json({ ok: true, error: 'Company not found' });
  }

  const botToken = company.channelsConfig?.telegram?.botToken || config.telegram.botToken;

  // Handle Callback Queries (like Inline Keyboard buttons)
  if (callback_query) {
    const data = callback_query.data;
    const chatId = callback_query.message.chat.id.toString();
    
    // e.g. "feedback:<ticketId>:<rating>"
    if (data && data.startsWith('feedback:')) {
      const parts = data.split(':');
      if (parts.length === 3) {
        const ticketId = parts[1];
        const rating = parseInt(parts[2], 10);
        
        const customer = await User.findOne({ companyId: company._id, telegramChatId: chatId });
        if (customer) {
          try {
            const { submitFeedback } = await import('../services/ticket.service.js');
            await submitFeedback(company._id, ticketId, customer._id, { rating });
            
            // Edit the message or send a thank you
            await sendTelegramMessage(botToken, chatId, `Thank you! Your rating of ${rating} ⭐ has been recorded. Would you like to leave a comment? Just type it below.`);
          } catch (err) {
            await sendTelegramMessage(botToken, chatId, `Could not record feedback: ${err.message}`);
          }
        }
      }
    }
    
    // Always acknowledge the callback query
    try {
      await axios.post(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
        callback_query_id: callback_query.id
      });
    } catch(e) {}
    
    return res.status(200).json({ ok: true });
  }

  if (!message || !message.text) {
    console.log('[TG Webhook] No message or no text, skipping');
    return res.status(200).json({ ok: true });
  }

  const chatId = message.chat.id.toString();
  const text = message.text || message.caption || '';
  const from = message.from;

  // Telegram Media
  const photo = message.photo;
  const voice = message.voice || message.audio;
  const document = message.document;


  console.log(`[TG Webhook] Company: ${company.name}, botToken exists: ${!!botToken}, user text: "${text.substring(0, 50)}"`);

  // Find or create user by telegramChatId
  let user = await User.findOne({ companyId: company._id, telegramChatId: chatId });
  let isNewUser = false;

  if (!user) {
    const telegramName = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Telegram User';
    const email = `tg_${chatId}@telegram.placeholder`;

    user = await User.create({
      companyId: company._id,
      name: telegramName,
      email,
      passwordHash: `tg_${Date.now()}_${Math.random().toString(36)}`,
      role: ROLES.CUSTOMER,
      telegramChatId: chatId,
      onboardingStep: 1,
    });
    isNewUser = true;
  }

  // === Handle /start command ===
  if (text.trim() === '/start') {
    // Close any existing active session so /start always begins fresh
    const activeSession = await ChatSession.findOne({
      companyId: company._id,
      userId: user._id,
      channel: CHANNELS.TELEGRAM,
      status: 'active',
    });

    if (activeSession) {
      activeSession.status = 'closed';
      activeSession.isAgentHandling = false;
      activeSession.endedAt = new Date();
      await activeSession.save();
      console.log(`[TG Webhook] /start — closed old session ${activeSession.sessionId}`);
    }

    if (user.onboardingStep === 0) {
      // Already onboarded, welcome back with a fresh session
      await sendTelegramMessage(
        botToken,
        chatId,
        `Welcome back, *${user.name}*! 👋\n\nHow can I help you today?\n\nYou can ask me about:\n• 📦 Packages & Plans\n• 💳 Billing & Payments\n• 🌐 Network Issues\n• 📋 Check your tickets\n\nOr type *"agent"* anytime to talk to a human.\nType /reset to start a new conversation.`
      );
    } else {
      // New user, start onboarding
      await sendTelegramMessage(
        botToken,
        chatId,
        `Welcome to *${company.name}* Customer Support! 👋\n\nI'm your AI assistant and I'm here to help you.\n\nFirst, let me get to know you.\n\nWhat is your *full name*?`
      );
    }
    return res.status(200).json({ ok: true });
  }

  // === Handle /reset command — close current session and start fresh ===
  if (text.trim() === '/reset') {
    const activeSession = await ChatSession.findOne({
      companyId: company._id,
      userId: user._id,
      channel: CHANNELS.TELEGRAM,
      status: 'active',
    });

    if (activeSession) {
      activeSession.status = 'closed';
      activeSession.isAgentHandling = false;
      activeSession.endedAt = new Date();
      await activeSession.save();
      console.log(`[TG Webhook] /reset — closed session ${activeSession.sessionId}`);
    }

    await sendTelegramMessage(
      botToken,
      chatId,
      `Session reset! ✅\n\nHow can I help you today, *${user.name}*?\n\nYou can ask me about:\n• 📦 Packages & Plans\n• 💳 Billing & Payments\n• 🌐 Network Issues\n\nOr type *"agent"* anytime to talk to a human.`
    );
    return res.status(200).json({ ok: true });
  }

  // === Onboarding flow for new users ===
  console.log(`[TG Webhook] User: ${user.name}, onboardingStep: ${user.onboardingStep}, isNew: ${isNewUser}`);
  if (user.onboardingStep > 0) {
    if (user.onboardingStep === 1) {
      // They replied with their name
      user.name = text.trim();
      user.onboardingStep = 2;
      await user.save();

      await sendTelegramMessage(
        botToken,
        chatId,
        `Nice to meet you, *${user.name}*! 😊\n\nPlease share your *phone number* so I can look up your account.`
      );
      return res.status(200).json({ ok: true });
    }

    if (user.onboardingStep === 2) {
      // They replied with their phone number
      user.phone = text.trim();
      user.onboardingStep = 0;
      await user.save();

      await sendTelegramMessage(
        botToken,
        chatId,
        `You're all set, *${user.name}*! ✅\n\n📋 *Your profile:*\n• Name: ${user.name}\n• Phone: ${user.phone}\n\nNow, how can I help you? You can ask me about:\n• 📦 Packages & Plans\n• 💳 Billing & Payments\n• 🌐 Network Issues\n\nOr type *"agent"* anytime to talk to a human.`
      );
      return res.status(200).json({ ok: true });
    }
  }

  // === Normal AI pipeline (onboarding complete) ===

  // Find or create an active session
  let session = await ChatSession.findOne({
    companyId: company._id,
    userId: user._id,
    channel: CHANNELS.TELEGRAM,
    status: 'active',
  });

  if (!session) {
    session = await chatService.createSession(company._id, user._id, CHANNELS.TELEGRAM);
  }

  await logEvent({
    companyId: company._id,
    eventType: EVENT_TYPES.CHANNEL_INBOUND,
    entityType: 'chat_session',
    entityId: session._id,
    metadata: { channel: 'telegram', message: text.substring(0, 200) },
  });

  // === Process incoming message (text or media) ===
  console.log('[TG Webhook] Entering message processing...');

  let mediaInfo = null;
  if (photo) {
    // photo is an array of different sizes, pick the largest one (last item)
    const fileId = photo[photo.length - 1].file_id;
    const download = await telegramService.downloadFile(botToken, fileId, 'uploads/images/');
    mediaInfo = { type: 'image', ...download };
  } else if (voice) {
    const fileId = voice.file_id;
    const download = await telegramService.downloadFile(botToken, fileId, 'uploads/audio/');
    mediaInfo = { type: 'audio', ...download };
  } else if (document) {
    const fileId = document.file_id;
    const download = await telegramService.downloadFile(botToken, fileId, 'uploads/files/');
    mediaInfo = { type: 'file', ...download };
  }

  // Update session with user message (text or media)
  const userMsg = {
    role: 'user',
    content: text,
    timestamp: new Date(),
    meta: { channel: 'telegram', telegramMessageId: message.message_id },
  };

  if (mediaInfo) {
    userMsg.mediaUrl = mediaInfo.relativeUrl;
    userMsg.mediaType = mediaInfo.type;
    userMsg.fileName = mediaInfo.fileName;
    userMsg.fileSize = mediaInfo.fileSize;
    userMsg.mimeType = mediaInfo.mimeType;
  }

  session.messages.push(userMsg);
  session.messageCount += 1;
  session.lastActivity = new Date();
  await session.save();

  // If agent is handling, forward and exit
  const lastAgentMessage = [...session.messages].reverse().find((m) => m.role === 'agent');
  const idleThreshold = 10 * 60 * 1000; // 10 minutes
  const lastAgentTime = lastAgentMessage?.timestamp ? new Date(lastAgentMessage.timestamp).getTime() : 0;
  const sessionStartTime = new Date(session.lastActivity).getTime();
  const referenceTime = lastAgentTime || sessionStartTime;
  const isAgentIdle = (Date.now() - referenceTime) > idleThreshold;

  if (session.isAgentHandling && !isAgentIdle) {
    console.log('[TG Webhook] Agent is handling — forwarding to Socket.IO and exit');
    try {
      const io = getIO();
      const msgPayload = {
        sessionId: session.sessionId,
        userId: user._id,
        userName: user.name,
        message: text,
        role: 'user',
        channel: 'telegram',
        timestamp: new Date(),
        mediaUrl: userMsg.mediaUrl,
        mediaType: userMsg.mediaType,
        fileName: userMsg.fileName,
        mimeType: userMsg.mimeType,
      };
      
      io.of('/admin').to(`company:${company._id}`).emit('chat:customerMessage', msgPayload);

      const linkedTicket = await Ticket.findOne({
        companyId: company._id,
        'context.sessionId': session.sessionId,
      });
      if (linkedTicket) {
        io.of('/admin')
          .to(`company:${company._id}:ticket:${linkedTicket._id}`)
          .emit('ticket:message:new', {
            ...msgPayload,
            ticketId: linkedTicket._id,
            ticketNumber: linkedTicket.ticketNumber,
          });
      }
    } catch (socketErr) {
      console.error('Socket emit error:', socketErr.message);
    }
    return res.status(200).json({ ok: true });
  }

  // === AI pipeline (only for text if not agent handled) ===
  // If user sends media, we might just acknowledge it or summarize via AI
  // For now, let's process text part or just acknowledge media
  let aiAnswer;
  let result;
  
  if (text || !mediaInfo) {
    result = await chatService.processMessage(
      company._id,
      session.sessionId,
      text || (mediaInfo ? `Sent a ${mediaInfo.type}` : ''),
      CHANNELS.TELEGRAM
    );
    aiAnswer = result.aiResponse.answer;
  } else {
    // Only media with no text
    aiAnswer = `أنا استلمت الـ ${mediaInfo.type === 'audio' ? 'رسالة الصوتية' : mediaInfo.type === 'image' ? 'صورة' : 'ملف'} بتاعتك. خليني أشوفها وأساعدك.`;
    // We still want to push this as an assistant message
    session.messages.push({
      role: 'assistant',
      content: aiAnswer,
      timestamp: new Date(),
      meta: { channel: 'telegram', type: 'media_ack' },
    });
    await session.save();
  }

  // Send reply via Telegram API
  if (botToken) {
    await telegramService.sendMessage(botToken, chatId, aiAnswer);

    if (result?.ticket) {
      await telegramService.sendMessage(
        botToken,
        chatId,
        `🎫 A support ticket has been created for you.\n\n*Ticket #:* ${result.ticket.ticketNumber}\n*Category:* ${result.ticket.category}\n*Priority:* ${result.ticket.priority}\n\nAn agent will reach out to you soon. You can continue chatting with me in the meantime.`
      );
    }
  }

  // Emit realtime events
  try {
    const io = getIO();
    if (result?.ticket) {
      io.of('/admin').to(`company:${company._id}`).emit('ticket:new', {
        ticket: result.ticket,
        sessionId: session.sessionId,
        channel: 'telegram',
      });
    }
  } catch (socketErr) {
    console.error('Socket emit error:', socketErr.message);
  }

  res.status(200).json({ ok: true });
});

/**
 * POST /api/v1/channels/whatsapp/mock-webhook
 * WhatsApp mock webhook handler
 */
const whatsappMockWebhook = asyncHandler(async (req, res) => {
  const { companySlug, entry } = req.body;

  const company = await Company.findOne({ slug: companySlug, isActive: true });
  if (!company) {
    return sendSuccess(res, null, 'Company not found', 200);
  }

  const results = [];

  for (const e of entry) {
    for (const change of e.changes) {
      const messages = change.value?.messages || [];
      const contacts = change.value?.contacts || [];

      for (const msg of messages) {
        const phone = msg.from;
        const text = msg.text?.body;
        if (!text) continue;

        const contactName =
          contacts.find((c) => c.wa_id === phone)?.profile?.name || `WhatsApp ${phone}`;

        // Find or create user by phone
        let user = await User.findOne({ companyId: company._id, phone });
        if (!user) {
          user = await User.create({
            companyId: company._id,
            name: contactName,
            email: `wa_${phone}@whatsapp.placeholder`,
            passwordHash: `wa_${Date.now()}_${Math.random().toString(36)}`,
            role: ROLES.CUSTOMER,
            phone,
          });
        }

        // Find or create session
        let session = await ChatSession.findOne({
          companyId: company._id,
          userId: user._id,
          channel: CHANNELS.WHATSAPP_MOCK,
          status: 'active',
        });

        if (!session) {
          session = await chatService.createSession(
            company._id,
            user._id,
            CHANNELS.WHATSAPP_MOCK
          );
        }

        await logEvent({
          companyId: company._id,
          eventType: EVENT_TYPES.CHANNEL_INBOUND,
          entityType: 'chat_session',
          entityId: session._id,
          metadata: { channel: 'whatsapp_mock', message: text.substring(0, 200) },
        });

        // Process through AI pipeline
        const result = await chatService.processMessage(
          company._id,
          session.sessionId,
          text,
          CHANNELS.WHATSAPP_MOCK
        );

        results.push({
          to: phone,
          type: 'text',
          text: { body: result.aiResponse.answer },
          meta: {
            intent: result.aiResponse.detectedIntent,
            confidence: result.aiResponse.confidence,
            escalated: result.escalated,
            ticketNumber: result.ticket?.ticketNumber || null,
          },
        });

        // Emit events
        try {
          const io = getIO();
          if (result.ticket) {
            io.of('/admin').to(`company:${company._id}`).emit('ticket:new', {
              ticket: result.ticket,
              channel: 'whatsapp_mock',
            });
          }
        } catch (socketErr) {
          console.error('Socket emit error:', socketErr.message);
        }
      }
    }
  }

  sendSuccess(res, { replies: results }, 'WhatsApp mock webhook processed');
});

export { telegramWebhook, whatsappMockWebhook };
