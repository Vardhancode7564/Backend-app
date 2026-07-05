const authService = require('../services/auth.service');
const ApiResponse = require('../utils/apiResponse');

const register = async (req, res, next) => {
  try {
        const { email, password } = req.body;
        const user = await authService.register(email, password);
        return ApiResponse.success(res, user, 'User registered successfully. Please check your console log for the OTP code.', 201);
    }catch (error) {
        next(error);
    }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const data = await authService.login(email, password);
    return ApiResponse.success(res, data, 'Login successful');
  } catch (error) {
    next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const result = await authService.verifyEmail(email, otp);
    return ApiResponse.success(res, null, result.message);
  } catch (error) {
    next(error);
  }
};

const refreshTokens = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const tokens = await authService.refreshTokens(refreshToken);
    return ApiResponse.success(res, tokens, 'Tokens refreshed successfully');
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const result = await authService.logout(refreshToken);
    return ApiResponse.success(res, null, result.message);
  } catch (error) {
    next(error);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await authService.forgotPassword(email);
    return ApiResponse.success(res, null, result.message);
  } catch (error) {
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { email, otp, password } = req.body;
    const result = await authService.resetPassword(email, otp, password);
    return ApiResponse.success(res, null, result.message);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  verifyEmail,
  refreshTokens,
  logout,
  forgotPassword,
  resetPassword,
};  