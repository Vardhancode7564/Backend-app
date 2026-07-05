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

/**
 * Creates database tables and seeds initial roles if they do not exist
 */
const initializeSchema = async (client) => {
  // 1. Enable uuid extension
  await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";');

  // 2. Create roles table
  await client.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id SERIAL PRIMARY KEY,
      name VARCHAR(50) UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 3. Create users table with UUID primary key and otp_attempts count
  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      is_email_verified BOOLEAN DEFAULT FALSE,
      role_id INT REFERENCES roles(id) ON DELETE SET NULL,
      otp VARCHAR(255) NULL,
      otp_expires_at TIMESTAMP NULL,
      otp_attempts INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Ensure column exists for users who already ran the script earlier
  await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_attempts INT DEFAULT 0;');

  // 4. Create refresh_tokens table referencing users(id) UUID
  await client.query(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id SERIAL PRIMARY KEY,
      token VARCHAR(500) UNIQUE NOT NULL,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // 5. Seed default roles
  await client.query(`
    INSERT INTO roles (name) 
    VALUES ('admin'), ('user') 
    ON CONFLICT (name) DO NOTHING;
  `);

  logger.info('PostgreSQL schema initialized and seeded successfully');
};

const connectPostgres = async () => {
  try {
    const client = await pool.connect();
    logger.info('Successfully connected to PostgreSQL database');
    
    // Auto-create tables & seed default roles on connection
    await initializeSchema(client);
    
    client.release();
  } catch (error) {
    logger.error('PostgreSQL connection error:', error);
    throw error;
  }
};

module.exports = { pool, connectPostgres }; 