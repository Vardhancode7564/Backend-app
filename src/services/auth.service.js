const bcrypt = require('bcrypt');
const { pool } = require('../database/postgres');
const { generateToken, verifyToken } = require('../utils/token');
const { config } = require('../config');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

/**
 * Generate 6-digit numeric OTP code
 */
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Create a new user (Register)
 */
const register = async (email, password) => {
  // Check if user already exists
  const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existingUser.rows.length > 0) {
    throw new ApiError(400, 'Email is already registered');
  }

  // Hash password
  const hashedPassword = await bcrypt.hash(password, 10);

  // Fetch the default 'user' role id
  const roleResult = await pool.query("SELECT id FROM roles WHERE name = 'user'");
  const roleId = roleResult.rows[0].id;

  // Generate Email Verification OTP (valid for 10 minutes)
  const otp = generateOTP();
  const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

  // Insert user into DB
  const insertQuery = `
    INSERT INTO users (email, password, role_id, otp, otp_expires_at)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, email, is_email_verified;
  `;
  const newUser = await pool.query(insertQuery, [email, hashedPassword, roleId, otp, otpExpiresAt]);

  // Mock Email sending by logging OTP code to the Winston console
  logger.info(`[MOCK EMAIL SERVICE] OTP for email verification sent to ${email}: ${otp}`);

  return newUser.rows[0];
};

/**
 * Login with email and password
 */
const login = async (email, password) => {
  // Query user and join their role name
  const query = `
    SELECT u.*, r.name as role_name 
    FROM users u 
    LEFT JOIN roles r ON u.role_id = r.id 
    WHERE u.email = $1
  `;
  const result = await pool.query(query, [email]);
  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new ApiError(401, 'Incorrect email or password');
  }

  // Generate tokens
  const payload = { sub: user.id, email: user.email, role: user.role_name };
  const accessToken = generateToken(payload, config.jwt.secret, config.jwt.accessExpiration);
  
  const refreshPayload = { sub: user.id };
  const refreshToken = generateToken(refreshPayload, config.jwt.refreshSecret, config.jwt.refreshExpiration);

  // Save refresh token in DB
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days expiration
  await pool.query(
    'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
    [refreshToken, user.id, expiresAt]
  );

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
};

/**
 * Verify Email using OTP code
 */
const verifyEmail = async (email, otp) => {
  const query = 'SELECT * FROM users WHERE email = $1';
  const result = await pool.query(query, [email]);
  const user = result.rows[0];

  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  if (user.otp !== otp || new Date(user.otp_expires_at) < new Date()) {
    throw new ApiError(400, 'Invalid or expired OTP code');
  }

  // Clear OTP and set user to verified
  await pool.query(
    'UPDATE users SET is_email_verified = TRUE, otp = NULL, otp_expires_at = NULL WHERE id = $1',
    [user.id]
  );

  return { message: 'Email verified successfully' };
};

/**
 * Refresh Access & Refresh tokens
 */
const refreshTokens = async (refreshToken) => {
  try {
    // 1. Verify token signature
    const decoded = verifyToken(refreshToken, config.jwt.refreshSecret);

    // 2. Check if token exists in database
    const tokenResult = await pool.query(
      'SELECT * FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()',
      [refreshToken]
    );
    const dbToken = tokenResult.rows[0];

    if (!dbToken) {
      throw new ApiError(401, 'Invalid or expired refresh token');
    }

    // 3. Fetch user details
    const userResult = await pool.query(
      'SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1',
      [decoded.sub]
    );
    const user = userResult.rows[0];

    if (!user) {
      throw new ApiError(401, 'User not found');
    }

    // 4. Generate new tokens
    const payload = { sub: user.id, email: user.email, role: user.role_name };
    const newAccessToken = generateToken(payload, config.jwt.secret, config.jwt.accessExpiration);
    
    const refreshPayload = { sub: user.id };
    const newRefreshToken = generateToken(refreshPayload, config.jwt.refreshSecret, config.jwt.refreshExpiration);

    // 5. Delete old refresh token, insert new refresh token
    await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await pool.query(
      'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
      [newRefreshToken, user.id, newExpiresAt]
    );

    return {
      access: { token: newAccessToken, expires: config.jwt.accessExpiration },
      refresh: { token: newRefreshToken, expires: config.jwt.refreshExpiration }
    };
  } catch (error) {
    throw new ApiError(401, 'Authentication failed during token refresh');
  }
};

/**
 * Logout (Revoke Refresh Token)
 */
const logout = async (refreshToken) => {
  const result = await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
  if (result.rowCount === 0) {
    throw new ApiError(400, 'Refresh token not found');
  }
  return { message: 'Logged out successfully' };
};

/**
 * Request Password Reset (Forgot Password)
 */
const forgotPassword = async (email) => {
  const result = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const user = result.rows[0];

  if (!user) {
    throw new ApiError(404, 'No account found with this email');
  }

  // Generate OTP
  const otp = generateOTP();
  const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

  // Save OTP in users table
  await pool.query(
    'UPDATE users SET otp = $1, otp_expires_at = $2 WHERE id = $3',
    [otp, otpExpiresAt, user.id]
  );

  logger.info(`[MOCK EMAIL SERVICE] Password reset OTP sent to ${email}: ${otp}`);

  return { message: 'Password reset OTP sent to your email' };
};

/**
 * Reset Password using OTP
 */
const resetPassword = async (email, otp, newPassword) => {
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = result.rows[0];

  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  if (user.otp !== otp || new Date(user.otp_expires_at) < new Date()) {
    throw new ApiError(400, 'Invalid or expired OTP code');
  }

  // Hash new password and clear OTP
  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await pool.query(
    'UPDATE users SET password = $1, otp = NULL, otp_expires_at = NULL WHERE id = $2',
    [hashedPassword, user.id]
  );

  return { message: 'New Password Created Successfully' };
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