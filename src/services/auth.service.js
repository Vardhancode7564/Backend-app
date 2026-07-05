const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { pool } = require('../database/postgres');
const { generateToken, verifyToken } = require('../utils/token');
const { config } = require('../config');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Converts dynamic string values like '7d', '15m', '2h' into milliseconds
 */
const parseExpirationToMs = (expirationStr) => {
  const value = parseInt(expirationStr, 10);
  const unit = expirationStr.replace(value.toString(), '').trim().toLowerCase();
  
  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return 7 * 24 * 60 * 60 * 1000; // default 7 days
  }
};

const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Register a new user
 */
const register = async (email, password) => {
  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    
    // Check if user already exists
    const existingUser = await dbClient.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      throw new ApiError(400, 'Email is already registered');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Fetch the default 'user' role id
    const roleResult = await dbClient.query("SELECT id FROM roles WHERE name = 'user'");
    const roleId = roleResult.rows[0].id;

    // Generate Email Verification OTP
    const otp = generateOTP();
    const hashedOtp = await bcrypt.hash(otp, 10); // Hash OTP credential
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes limit

    // Insert user into DB
    const insertQuery = `
      INSERT INTO users (email, password, role_id, otp, otp_expires_at, otp_attempts)
      VALUES ($1, $2, $3, $4, $5, 0)
      RETURNING id, email, is_email_verified;
    `;
    const newUser = await dbClient.query(insertQuery, [email, hashedPassword, roleId, hashedOtp, otpExpiresAt]);

    await dbClient.query('COMMIT');
    
    logger.info(`[MOCK EMAIL SERVICE] OTP for email verification sent to ${email}: ${otp}`);
    return newUser.rows[0];
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }
};

/**
 * Login with email and password
 */
const login = async (email, password) => {
  const query = `
    SELECT u.*, r.name as role_name 
    FROM users u 
    LEFT JOIN roles r ON u.role_id = r.id 
    WHERE u.email = $1
  `;
  const result = await pool.query(query, [email]);
  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(password, user.password))) {
    logger.warn(`Failed login attempt for ${email}`);
    throw new ApiError(401, 'Incorrect email or password');
  }

  // 1. Enforce email verification before logging in
  if (!user.is_email_verified) {
    throw new ApiError(403, 'Please verify your email before logging in.');
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');

    // 2. Generate tokens with JTI for tracking sessions
    const jti = crypto.randomUUID();
    const payload = { sub: user.id, email: user.email, role: user.role_name, jti };
    const accessToken = generateToken(payload, config.jwt.secret, config.jwt.accessExpiration);
    
    const refreshPayload = { sub: user.id, jti };
    const refreshToken = generateToken(refreshPayload, config.jwt.refreshSecret, config.jwt.refreshExpiration);

    // Hash the refresh token before storing it
    const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
    const expiresMs = parseExpirationToMs(config.jwt.refreshExpiration);
    const expiresAt = new Date(Date.now() + expiresMs);

    // Save refresh token in DB
    await dbClient.query(
      'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
      [hashedRefreshToken, user.id, expiresAt]
    );

    await dbClient.query('COMMIT');
    
    logger.info(`${user.email} logged in successfully`);

    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role_name,
        isEmailVerified: user.is_email_verified
      },
      tokens: {
        access: { token: accessToken, expires: config.jwt.accessExpiration },
        refresh: { token: refreshToken, expires: config.jwt.refreshExpiration }
      }
    };
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }
};

/**
 * Verify Email using OTP code
 */
const verifyEmail = async (email, otp) => {
  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    
    const query = 'SELECT * FROM users WHERE email = $1';
    const result = await dbClient.query(query, [email]);
    const user = result.rows[0];

    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    // Force validation limit (3 maximum failures)
    if (user.otp_attempts >= 3) {
      await dbClient.query(
        'UPDATE users SET otp = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE id = $1',
        [user.id]
      );
      await dbClient.query('COMMIT');
      throw new ApiError(400, 'Too many invalid OTP attempts. Please request a new OTP.');
    }

    const isOtpValid = user.otp && (await bcrypt.compare(otp, user.otp));
    const isExpired = new Date(user.otp_expires_at) < new Date();

    if (!isOtpValid || isExpired) {
      await dbClient.query(
        'UPDATE users SET otp_attempts = otp_attempts + 1 WHERE id = $1',
        [user.id]
      );
      await dbClient.query('COMMIT');
      throw new ApiError(400, 'Invalid or expired OTP code');
    }

    // Clear OTP details upon successful verification
    await dbClient.query(
      'UPDATE users SET is_email_verified = TRUE, otp = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE id = $1',
      [user.id]
    );

    await dbClient.query('COMMIT');
    return { message: 'Email verified successfully' };
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }
};

/**
 * Refresh Access & Refresh tokens
 */
const refreshTokens = async (refreshToken) => {
  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    
    const decoded = verifyToken(refreshToken, config.jwt.refreshSecret);

    // Fetch active user tokens
    const tokenResult = await dbClient.query(
      'SELECT * FROM refresh_tokens WHERE user_id = $1 AND expires_at > NOW()',
      [decoded.sub]
    );
    const dbTokens = tokenResult.rows;

    // Securely compare the client refresh token against stored hashes
    let matchedToken = null;
    for (const token of dbTokens) {
      if (await bcrypt.compare(refreshToken, token.token)) {
        matchedToken = token;
        break;
      }
    }

    if (!matchedToken) {
      throw new ApiError(401, 'Invalid or expired refresh token');
    }

    const userResult = await dbClient.query(
      'SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1',
      [decoded.sub]
    );
    const user = userResult.rows[0];

    if (!user) {
      throw new ApiError(401, 'User not found');
    }

    // Generate new tokens
    const jti = crypto.randomUUID();
    const payload = { sub: user.id, email: user.email, role: user.role_name, jti };
    const newAccessToken = generateToken(payload, config.jwt.secret, config.jwt.accessExpiration);
    
    const refreshPayload = { sub: user.id, jti };
    const newRefreshToken = generateToken(refreshPayload, config.jwt.refreshSecret, config.jwt.refreshExpiration);

    // Delete used refresh token, write new hashed refresh token
    await dbClient.query('DELETE FROM refresh_tokens WHERE id = $1', [matchedToken.id]);
    
    const hashedNewRefreshToken = await bcrypt.hash(newRefreshToken, 10);
    const expiresMs = parseExpirationToMs(config.jwt.refreshExpiration);
    const newExpiresAt = new Date(Date.now() + expiresMs);
    
    await dbClient.query(
      'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
      [hashedNewRefreshToken, user.id, newExpiresAt]
    );

    await dbClient.query('COMMIT');
    return {
      access: { token: newAccessToken, expires: config.jwt.accessExpiration },
      refresh: { token: newRefreshToken, expires: config.jwt.refreshExpiration }
    };
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw new ApiError(401, 'Authentication failed during token refresh');
  } finally {
    dbClient.release();
  }
};

/**
 * Logout
 */
const logout = async (refreshToken) => {
  let decoded;
  try {
    decoded = verifyToken(refreshToken, config.jwt.refreshSecret);
  } catch (e) {
    throw new ApiError(400, 'Invalid refresh token');
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    
    const tokenResult = await dbClient.query(
      'SELECT * FROM refresh_tokens WHERE user_id = $1',
      [decoded.sub]
    );
    const dbTokens = tokenResult.rows;

    let matchedTokenId = null;
    for (const token of dbTokens) {
      if (await bcrypt.compare(refreshToken, token.token)) {
        matchedTokenId = token.id;
        break;
      }
    }

    if (!matchedTokenId) {
      throw new ApiError(400, 'Refresh token not found');
    }

    await dbClient.query('DELETE FROM refresh_tokens WHERE id = $1', [matchedTokenId]);
    await dbClient.query('COMMIT');
    return { message: 'Logged out successfully' };
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }
};

/**
 * Forgot Password (Email Enumeration Protected)
 */
const forgotPassword = async (email) => {
  const result = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const user = result.rows[0];

  // Prevent enumeration attacks: always return same message
  if (!user) {
    logger.info(`Forgot password request for non-existent email: ${email}`);
    return { message: 'If an account exists with that email, a password reset OTP has been sent' };
  }

  // Generate and hash OTP
  const otp = generateOTP();
  const hashedOtp = await bcrypt.hash(otp, 10);
  const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await pool.query(
    'UPDATE users SET otp = $1, otp_expires_at = $2, otp_attempts = 0 WHERE id = $3',
    [hashedOtp, otpExpiresAt, user.id]
  );

  logger.info(`[MOCK EMAIL SERVICE] Password reset OTP sent to ${email}: ${otp}`);

  return { message: 'If an account exists with that email, a password reset OTP has been sent' };
};

/**
 * Reset Password using OTP
 */
const resetPassword = async (email, otp, newPassword) => {
  if (newPassword.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters');
  }

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');
    
    const result = await dbClient.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];

    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    if (user.otp_attempts >= 3) {
      await dbClient.query(
        'UPDATE users SET otp = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE id = $1',
        [user.id]
      );
      await dbClient.query('COMMIT');
      throw new ApiError(400, 'Too many invalid OTP attempts. Please request a new OTP.');
    }

    const isOtpValid = user.otp && (await bcrypt.compare(otp, user.otp));
    const isExpired = new Date(user.otp_expires_at) < new Date();

    if (!isOtpValid || isExpired) {
      await dbClient.query(
        'UPDATE users SET otp_attempts = otp_attempts + 1 WHERE id = $1',
        [user.id]
      );
      await dbClient.query('COMMIT');
      throw new ApiError(400, 'Invalid or expired OTP code');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    
    // Reset password
    await dbClient.query(
      'UPDATE users SET password = $1, otp = NULL, otp_expires_at = NULL, otp_attempts = 0 WHERE id = $2',
      [hashedPassword, user.id]
    );

    // Revoke all active refresh sessions for security
    await dbClient.query('DELETE FROM refresh_tokens WHERE user_id = $1', [user.id]);

    await dbClient.query('COMMIT');
    return { message: 'New Password Created Successfully' };
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }
};

module.exports = {
  register,
  login,
  verifyEmail,
  refreshTokens,
  logout,
  forgotPassword,
  resetPassword
};