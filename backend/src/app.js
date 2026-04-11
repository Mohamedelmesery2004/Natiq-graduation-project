import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import config from './config/index.js';

// Import routes
import authRoutes from './routes/auth.routes.js';
import platformRoutes from './routes/platform.routes.js';
import adminUserRoutes from './routes/admin.user.routes.js';
import knowledgeRoutes from './routes/knowledge.routes.js';
import embeddingRoutes from './routes/embedding.routes.js';
import chatRoutes from './routes/chat.routes.js';
import adminChatRoutes from './routes/admin.chat.routes.js';
import ticketRoutes from './routes/ticket.routes.js';
import adminTicketRoutes from './routes/admin.ticket.routes.js';
import channelRoutes from './routes/channel.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import agentRoutes from './routes/agent.routes.js';

// Import middleware
import { errorHandler, notFound } from './middlewares/error.middleware.js';

const app = express();

// Trust proxy (needed for ngrok, reverse proxies, load balancers)
app.set('trust proxy', 1);

// Security
app.use(helmet());

// CORS
app.use(cors({ origin: config.cors.origin, credentials: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: { success: false, message: 'Too many requests, please try again later.' },
  validate: { xForwardedForHeader: false },
});
app.use('/api/', limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Compression
app.use(compression());

// Logging
if (config.env === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

// Health check
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'Natiq API is running', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/platform', platformRoutes);
app.use('/api/v1/admin/users', adminUserRoutes);
app.use('/api/v1/admin/knowledge', knowledgeRoutes);
app.use('/api/v1/admin/embeddings', embeddingRoutes);
app.use('/api/v1/chat', chatRoutes);
app.use('/api/v1/admin/chat', adminChatRoutes);
app.use('/api/v1/tickets', ticketRoutes);
app.use('/api/v1/admin/tickets', adminTicketRoutes);
app.use('/api/v1/channels', channelRoutes);
app.use('/api/v1/admin/analytics', analyticsRoutes);
app.use('/api/v1/agent', agentRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

export default app;
