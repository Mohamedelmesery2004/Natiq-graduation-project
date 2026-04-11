import { KnowledgeItem } from '../models/index.js';
import slugify from 'slugify';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess, sendPaginated } from '../utils/response.js';

/**
 * POST /api/v1/admin/knowledge
 */
const createKnowledgeItem = asyncHandler(async (req, res) => {
  const { type, title, subtitle, content, features, slug, isActive } = req.body;

  const itemSlug = slug || slugify(title, { lower: true, strict: true });

  // Check uniqueness within company
  const existing = await KnowledgeItem.findOne({ companyId: req.companyId, slug: itemSlug });
  if (existing) {
    throw ApiError.conflict('Knowledge item with this slug already exists');
  }

  const item = await KnowledgeItem.create({
    companyId: req.companyId,
    type,
    title,
    subtitle: subtitle || null,
    content,
    features: features || [],
    slug: itemSlug,
    isActive: isActive !== undefined ? isActive : true,
  });

  sendSuccess(res, { item }, 'Knowledge item created', 201);
});

/**
 * GET /api/v1/admin/knowledge
 */
const listKnowledgeItems = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, type, isActive, search } = req.query;

  const filter = { companyId: req.companyId };
  if (type) filter.type = type;
  if (isActive !== undefined) filter.isActive = isActive === 'true';
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: 'i' } },
      { content: { $regex: search, $options: 'i' } },
    ];
  }

  const total = await KnowledgeItem.countDocuments(filter);
  const items = await KnowledgeItem.find(filter)
    .sort({ updatedAt: -1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit))
    .select('-embeddingVector');

  sendPaginated(res, items, {
    page: parseInt(page),
    limit: parseInt(limit),
    total,
    pages: Math.ceil(total / parseInt(limit)),
  });
});

/**
 * GET /api/v1/admin/knowledge/:id
 */
const getKnowledgeItem = asyncHandler(async (req, res) => {
  const item = await KnowledgeItem.findOne({
    _id: req.params.id,
    companyId: req.companyId,
  }).select('-embeddingVector');

  if (!item) throw ApiError.notFound('Knowledge item not found');
  sendSuccess(res, { item });
});

/**
 * PUT /api/v1/admin/knowledge/:id
 */
const updateKnowledgeItem = asyncHandler(async (req, res) => {
  const item = await KnowledgeItem.findOne({
    _id: req.params.id,
    companyId: req.companyId,
  });
  if (!item) throw ApiError.notFound('Knowledge item not found');

  const allowed = ['type', 'title', 'subtitle', 'content', 'features', 'isActive'];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) {
      item[field] = req.body[field];
    }
  });

  await item.save();
  sendSuccess(res, { item: item.toJSON() }, 'Knowledge item updated');
});

/**
 * DELETE /api/v1/admin/knowledge/:id
 */
const deleteKnowledgeItem = asyncHandler(async (req, res) => {
  const item = await KnowledgeItem.findOneAndDelete({
    _id: req.params.id,
    companyId: req.companyId,
  });
  if (!item) throw ApiError.notFound('Knowledge item not found');
  sendSuccess(res, null, 'Knowledge item deleted');
});

export {
  createKnowledgeItem,
  listKnowledgeItems,
  getKnowledgeItem,
  updateKnowledgeItem,
  deleteKnowledgeItem,
};
