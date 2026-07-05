const mongoose = require('mongoose');
const { config } = require('../config');
const logger = require('../utils/logger');

const connectMongo = async () => {
  try {
    // Setup mongoose connection options
    await mongoose.connect(config.db.mongoUri);
    logger.info('Successfully connected to MongoDB database ✅');
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    throw error;
  }
};

module.exports = { connectMongo };
