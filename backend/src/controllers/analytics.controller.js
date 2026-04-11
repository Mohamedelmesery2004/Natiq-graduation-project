import * as analyticsService from '../services/analytics.service.js';
import * as agentService from '../services/agent.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

/**
 * GET /api/v1/admin/analytics/overview
 */
const getOverview = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const overview = await analyticsService.getOverview(req.companyId, { from, to });
  sendSuccess(res, { overview });
});

/**
 * GET /api/v1/admin/analytics/agents/overview
 * Per-agent performance metrics (manager/team-leader view)
 */
const getAgentsOverview = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const agents = await agentService.getAgentsOverview(req.companyId, { from, to });
  sendSuccess(res, { agents });
});

export { getOverview, getAgentsOverview };
