import * as embeddingService from '../services/embedding.service.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

/**
 * GET /api/v1/admin/embeddings/status
 */
const getStatus = asyncHandler(async (req, res) => {
  const status = await embeddingService.getEmbeddingStatus(req.companyId);
  sendSuccess(res, { status });
});

/**
 * POST /api/v1/admin/embeddings/sync
 */
const syncEmbeddings = asyncHandler(async (req, res) => {
  const { force = false, batchSize = 50 } = req.body || {};
  const result = await embeddingService.syncEmbeddings(req.companyId, { force, batchSize });
  sendSuccess(res, { result });
});

/**
 * POST /api/v1/admin/embeddings/items/:id
 */
const embedSingleItem = asyncHandler(async (req, res) => {
  const item = await embeddingService.embedKnowledgeItem(req.params.id);
  sendSuccess(res, {
    itemId: item._id,
    lastEmbeddedAt: item.lastEmbeddedAt,
    embeddingModel: item.embeddingModel,
  }, 'Item embedded successfully');
});

export { getStatus, syncEmbeddings, embedSingleItem };
