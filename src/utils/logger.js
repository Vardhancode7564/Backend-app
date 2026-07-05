const winston = require('winston');
const { config } = require('../config');

// Helper to format error objects so their stack traces are correctly logged
const enumerateErrorFormat = winston.format((info) => {
  if (info instanceof Error) {
    Object.assign(info, { message: info.stack });
  }
  return info;
});

const logger = winston.createLogger({
  level: config.env === 'development' ? 'debug' : 'info',
  format: winston.format.combine(
    enumerateErrorFormat(),
    config.env === 'development' ? winston.format.colorize() : winston.format.uncolorize(),
    winston.format.splat(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message }) => `${timestamp} [${level}]: ${message}`)
  ),
  transports: [
    new winston.transports.Console({
      stderrLevels: ['error'], // Send error logs to standard error stream
    }),
  ],
});

// If in production, also log to error and combined log files
if (config.env === 'production') {
  logger.add(
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      handleExceptions: true,
    })
  );
  logger.add(
    new winston.transports.File({
      filename: 'logs/combined.log',
      handleExceptions: true,
    })
  );
}

module.exports = logger;
