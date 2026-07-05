const ApiError = require('../utils/apiError');

/**
 * Middleware to restrict route access by user roles
 * @param {...string} allowedRoles - List of permitted roles (e.g., 'admin', 'user')
 */
const authorize = (...allowedRoles) => (req, res, next) => {
    if (!req.user) {
        return next(new ApiError(401, 'Please authenticate'));
    }
    if(allowedRoles.length&&!allowedRoles.includes(req.user.role)) {
        return next(new ApiError(403, 'Forbidden: You do not have permission to access this resource'));
    }
    next();
};

module.exports = authorize;