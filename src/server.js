const app = require('./app');
const { config } = require('./config');
const logger = require('./utils/logger');
const { connectPostgres } = require('./database/postgres');
const { connectMongo } = require('./database/mongo');
const { connectRedis } = require('./redis/client');

let server;

const startServer = async () => {
  try {
    logger.info('Connecting to databases...');
    
    // Connect to all three databases in parallel/sequence
    await connectPostgres();
    await connectMongo();
    await connectRedis();

    // Start Express listener only after database connections succeed
    server = app.listen(config.port, () => {
      logger.info(`Server is running in ${config.env} mode on port ${config.port}`);
    });
  } catch (error) {
    logger.error('Failed to start server due to database connection failure:', error);
    process.exit(1);
  }
};

// Boot the server
startServer();

// Handle unexpected errors (graceful shutdown)
const exitHandler = () => {
  if (server) {
    server.close(() => {
      logger.info('Server closed');
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error) => {
  logger.error(error);
  exitHandler();
};

process.on('uncaughtException', unexpectedErrorHandler);
process.on('unhandledRejection', unexpectedErrorHandler);

// Handle SIGTERM signal (e.g., from Docker container termination)
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received, shutting down gracefully');
  if (server) {
    server.close();
  }
});
