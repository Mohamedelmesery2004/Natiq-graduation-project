import axios from 'axios';
import config from '../config/index.js';

/**
 * Call Groq LLM API for AI responses
 * @param {Object} params
 * @param {string} params.systemPrompt - System-level instructions
 * @param {Array} params.messages - Conversation messages [{role, content}]
 * @param {string} params.userMessage - Current user message
 * @param {string[]} params.knowledgeContext - Retrieved knowledge snippets
 * @returns {Object} - { answer, detectedIntent, confidence, shouldEscalate, category, priority }
 */
export const getAIResponse = async ({ systemPrompt, messages = [], userMessage, knowledgeContext = [] }) => {
  if (!config.groq.apiKey) {
    throw new Error('Groq API key is not configured');
  }

  const knowledgeStr = knowledgeContext.length > 0
    ? `\n\nRelevant knowledge base information:\n${knowledgeContext.join('\n---\n')}`
    : '';

  const fullSystemPrompt = `${systemPrompt}${knowledgeStr}

IMPORTANT: You must respond with valid JSON in the following format:
{
  "answer": "Your helpful response to the customer",
  "detectedIntent": "short intent label like billing_inquiry, package_info, complaint, greeting, etc.",
  "confidence": 0.85,
  "shouldEscalate": false,
  "category": "billing|network|packages|complaint|payment|refund|other",
  "priority": "low|medium|high|urgent"
}

Rules:
- Set shouldEscalate to true if: customer explicitly asks for human agent, issue is too complex, or confidence is below 0.5
- Set confidence based on how well the knowledge base covers the question (0-1)
- Always be helpful, professional, and concise
- If the knowledge base doesn't have relevant info, acknowledge it and offer to connect to a human agent
- Respond in the same language the customer uses`;

  // Map session roles to valid API roles (system/user/assistant only)
  const apiMessages = [
    { role: 'system', content: fullSystemPrompt },
    ...messages.slice(-10).map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content,
    })),
    { role: 'user', content: userMessage },
  ];

  const response = await axios.post(
    `${config.groq.baseUrl}/chat/completions`,
    {
      model: config.groq.model,
      messages: apiMessages,
      temperature: 0.3,
      max_tokens: 1024,
      response_format: { type: 'json_object' },
    },
    {
      headers: {
        Authorization: `Bearer ${config.groq.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    }
  );

  const content = response.data.choices[0].message.content;
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    // If JSON parsing fails, return raw answer with defaults
    parsed = {
      answer: content,
      detectedIntent: 'unknown',
      confidence: 0.5,
      shouldEscalate: false,
      category: 'other',
      priority: 'medium',
    };
  }

  return {
    answer: parsed.answer || content,
    detectedIntent: parsed.detectedIntent || 'unknown',
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
    shouldEscalate: !!parsed.shouldEscalate,
    category: parsed.category || 'other',
    priority: parsed.priority || 'medium',
  };
};

