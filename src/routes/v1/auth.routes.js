const express = require('express');
const validate = require('../../middlewares/validate');
const authValidator = require('../../validators/auth.validator');
const authController = require('../../controllers/auth.controller');
const auth = require('../../middlewares/auth');

const router = express.Router();

router.post('/register', validate(authValidator.register), authController.register);
router.post('/login', validate(authValidator.login), authController.login);
router.post('/verify-email', validate(authValidator.verifyOtp), authController.verifyEmail);
router.post('/refresh-tokens', authController.refreshTokens);
router.post('/logout', authController.logout);
router.post('/forgot-password', validate(authValidator.forgotPassword), authController.forgotPassword);
router.post('/reset-password', validate(authValidator.resetPassword), authController.resetPassword);

router.get('/test-protected', auth, (req, res) => {
  res.json({ message: `Access granted to user ${req.user.email} with role: ${req.user.role}` });
});

module.exports = router;