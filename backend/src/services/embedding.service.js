import { KnowledgeItem } from '../models/index.js';
import { generateEmbedding, generateEmbeddings } from '../utils/embeddings.js';

/**
 * Embed a single knowledge item
 */
const embedKnowledgeItem = async (itemId) => {
  const item = await KnowledgeItem.findById(itemId);
  if (!item) throw new Error('Knowledge item not found');

  // Create text for embedding: combine title, subtitle, content, features
  const textParts = [item.title];
  if (item.subtitle) textParts.push(item.subtitle);
  textParts.push(item.content);
  if (item.features && item.features.length > 0) {
    textParts.push('Features: ' + item.features.join(', '));
  }
  const text = textParts.join('. ');

  const embedding = await generateEmbedding(text);

  item.embeddingVector = embedding;
  item.embeddingModel = 'BAAI/bge-small-en-v1.5';
  item.lastEmbeddedAt = new Date();
  await item.save();

  return item;
};

/**
 * Sync embeddings for all active knowledge items of a company
 */
const syncEmbeddings = async (companyId, { force = false, batchSize = 50 } = {}) => {
  const filter = { companyId, isActive: true };
  if (!force) {
    // Only embed items that haven't been embedded or were updated after last embedding
    filter.$or = [
      { lastEmbeddedAt: null },
      { $expr: { $gt: ['$updatedAt', '$lastEmbeddedAt'] } },
    ];
  }

  const items = await KnowledgeItem.find(filter).limit(batchSize);

  if (items.length === 0) {
    return { processed: 0, message: 'All items are up to date' };
  }

  let processed = 0;
  let errors = 0;

  // Process in batches to avoid API rate limits
  for (const item of items) {
    try {
      await embedKnowledgeItem(item._id);
      processed++;
    } catch (error) {
      console.error(`Embedding error for item ${item._id}:`, error.message);
      errors++;
    }
    // Small delay to avoid rate limiting
    if (processed % 5 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  return {
    processed,
    errors,
    total: items.length,
    message: `Processed ${processed}/${items.length} items (${errors} errors)`,
  };
};

/**
 * Get embedding status for a company
 */
const getEmbeddingStatus = async (companyId) => {
  const totalActive = await KnowledgeItem.countDocuments({ companyId, isActive: true });
  const embedded = await KnowledgeItem.countDocuments({
    companyId,
    isActive: true,
    lastEmbeddedAt: { $ne: null },
    embeddingVector: { $exists: true, $ne: [] },
  });
  const pending = totalActive - embedded;
  const coverage = totalActive === 0 ? 100 : Math.round((embedded / totalActive) * 100);

  return { totalActive, embedded, pending, coverage };
};

export { embedKnowledgeItem, syncEmbeddings, getEmbeddingStatus };
