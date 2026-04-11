import http from 'http';
import app from './app.js';
import config from './config/index.js';
import connectDB from './config/db.js';
import { initializeSocket } from './sockets/index.js';

const startServer = async () => {
  // Connect to MongoDB
  await connectDB();

  // Create HTTP server
  const server = http.createServer(app);

  // Initialize Socket.IO
  initializeSocket(server);

  // Start listening
  server.listen(config.port, () => {
    console.log(`\n========================================`);
    console.log(`  Natiq API Server`);
    console.log(`  Environment: ${config.env}`);
    console.log(`  Port: ${config.port}`);
    console.log(`  API: http://localhost:${config.port}/api/v1`);
    console.log(`  Health: http://localhost:${config.port}/health`);
    console.log(`========================================\n`);
  });

  // Graceful shutdown
  const gracefulShutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
};

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
