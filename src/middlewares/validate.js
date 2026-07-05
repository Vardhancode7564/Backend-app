const Joi = require('joi');
const ApiError = require('../utils/apiError');

/**
 * Middleware to validate incoming request data against Joi schemas
 * @param {Object} schema - Joi validation schema containing keys: body, query, params
 */
const validate = (schema) => (req, res, next) => {
    const validKeys = ['params', 'query', 'body'];
    
    // Pick only the fields that are present in the validation schema
    const object = validKeys.reduce((obj, key) => {
        if (schema && schema[key]) {
            obj[key] = req[key];
        }
        return obj;
    }, {});

    // Construct validation schema object using Joi compile
    const schemaObject = validKeys.reduce((obj, key) => {
        if (schema && schema[key]) {
            obj[key] = schema[key];
        }
        return obj;
    }, {});

    const { value, error } = Joi.compile(schemaObject)
        .prefs({ errors: { label: 'key' }, abortEarly: false })
        .validate(object);

    if (error) {
        // Collect all error messages from validation details
        const errorMessage = error.details.map((details) => details.message).join(', ');
        return next(new ApiError(400, errorMessage));
    }

    // Assign validated and sanitized values (applying defaults) back to req
    Object.assign(req, value);
    return next();
};

module.exports = validate;