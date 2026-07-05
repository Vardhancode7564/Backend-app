const jwt = require('jsonwebtoken');
const { config } = require('../config');
/**
 * Generate a JWT token
 * @param {Object} payload - Payload to store in the token (e.g., userId, role)
 * @param {string} secret - Secret signature key
 * @param {string} expiresIn - Expiration duration (e.g., '15m', '7d')
 * @returns {string} The generated JWT token
 */
const generateToken=(payload,secret,expiresIn)=>{
    return jwt.sign(payload, secret, { expiresIn });    
}

/**
 * Verify a JWT token
 * @param {string} token - The JWT token to verify
 * @param {string} secret - Secret signature key to verify against
 * @returns {Object} The decoded token payload
 */
const verifyToken = (token, secret) => {
  return jwt.verify(token, secret);
};

module.exports = {
  generateToken,
  verifyToken,
};