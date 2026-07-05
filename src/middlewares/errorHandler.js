const { config } = require('../config');
const logger = require('../utils/logger');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

/**
 * Global Express Error Handling Middleware
 */
const errorHandler = (err, req, res, next) => {
    let { statusCode, message } = err;

    // If the error is not an instance of our custom ApiError, cast it
    if (!(err instanceof ApiError)) {
        statusCode = err.statusCode || 500;
        message = err.message || 'Internal Server Error';
        err = new ApiError(statusCode, message, false, err.stack);
    }

    // Determine message to send to the client
    const responseMessage = err.isOperational || config.env === 'development'
        ? message
        : 'Internal Server Error';

    // Log error using our Winston logger
    logger.error(err);

    // Send a standardized error response (include stack trace only in development)
    const errorDetails = config.env === 'development' ? { stack: err.stack } : null;

    return ApiResponse.error(res, responseMessage, statusCode, errorDetails);
};

module.exports = errorHandler;
