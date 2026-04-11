import { EventLog } from '../models/index.js';

/**
 * Log an event for analytics tracking
 */
const logEvent = async ({ companyId, eventType, entityType, entityId, metadata = {} }) => {
  try {
    await EventLog.create({
      companyId,
      eventType,
      entityType,
      entityId,
      timestamp: new Date(),
      metadata,
    });
  } catch (error) {
    // Non-blocking: log errors but don't break the main flow
    console.error('EventLog error:', error.message);
  }
};

export { logEvent };
