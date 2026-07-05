const { createClient } = require('redis');
const { config } = require('../config');
const logger = require('../utils/logger');

// Create Redis Client instance
const redisClient = createClient({
  url: config.db.redisUrl
});

redisClient.on('error', (err) => logger.error('Redis Client Error:', err));
redisClient.on('connect', () => logger.info('Successfully connected to Redis database ✅'));

const connectRedis = async () => {
  try {
    await redisClient.connect();
  } catch (error) {
    logger.error('Redis connection error:', error);
    throw error;
  }
};

module.exports = { redisClient, connectRedis };
