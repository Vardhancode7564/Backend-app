const dotenv = require('dotenv');
const Joi = require('joi');

// Load environment variables from .env
dotenv.config();

// Define a validation schema for the environment variables
const envVarsSchema = Joi.object()
  .keys({
    NODE_ENV: Joi.string().valid('production', 'development', 'test').default('development'),
    PORT: Joi.number().default(3000),
    DATABASE_URL: Joi.string().required().description('PostgreSQL Connection URL'),
    MONGODB_URI: Joi.string().required().description('MongoDB Connection URI'),
    REDIS_URL: Joi.string().required().description('Redis Connection URL'),
    JWT_SECRET: Joi.string().required().description('JWT Access Token Secret Key'),
    JWT_REFRESH_SECRET: Joi.string().required().description('JWT Refresh Token Secret Key'),
    JWT_ACCESS_EXPIRATION: Joi.string().default('15m').description('Access Token expiration duration'),
    JWT_REFRESH_EXPIRATION: Joi.string().default('7d').description('Refresh Token expiration duration'),
  })
  .unknown(); // Allow other environment variables that we don't validate

// Validate the environment variables
const { value: envVars, error } = envVarsSchema
  .prefs({ errors: { label: 'key' } })
  .validate(process.env);

if (error) {
  throw new Error(`Environment config validation error: ${error.message}`);
}

// Export the structured config object
module.exports = {
  env: envVars.NODE_ENV,
  port: envVars.PORT,
  db: {
    postgresUrl: envVars.DATABASE_URL,
    mongoUri: envVars.MONGODB_URI,
    redisUrl: envVars.REDIS_URL,
  },
  jwt: {
    secret: envVars.JWT_SECRET,
    refreshSecret: envVars.JWT_REFRESH_SECRET,
    accessExpiration: envVars.JWT_ACCESS_EXPIRATION,
    refreshExpiration: envVars.JWT_REFRESH_EXPIRATION,
  },
};
