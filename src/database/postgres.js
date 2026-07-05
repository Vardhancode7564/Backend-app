const { Pool } = require('pg');
const { config } = require('../config');
const logger = require('../utils/logger');

// Create a Postgres connection pool
const pool = new Pool({
  connectionString: config.db.postgresUrl,
  // Enable SSL connection for Cloud providers like Supabase/Neon
  ssl: config.db.postgresUrl.includes('supabase.co') || config.db.postgresUrl.includes('neon.tech') 
    ? { rejectUnauthorized: false } 
    : false
});

const connectPostgres = async () => {
  try {
    const client = await pool.connect();
    logger.info('Successfully connected to PostgreSQL database ✅');
    client.release();
  } catch (error) {
    logger.error('PostgreSQL connection error:', error);
    throw error;
  }
};

module.exports = { pool, connectPostgres };
