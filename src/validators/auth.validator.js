const Joi = require("joi");

const passwordCustom = (value, helpers) => {
  if (value.length < 8) {
    return helpers.message("Password must be at least 8 characters");
  }
  if (!value.match(/\d/) || !value.match(/[a-zA-Z]/)) {
    return helpers.message(
      "Password must contain at least one letter and one number",
    );
  }

  return value;
};

const register = {
  body: Joi.object({
    email: Joi.string().required().email(),
    password: Joi.string().required().custom(passwordCustom),
  }),
};

const login = {
  body: Joi.object({
    email: Joi.string().required().email(),
    password: Joi.string().required(),
  }),
};

const verifyOtp = {
  body: Joi.object().keys({
    email: Joi.string().required().email(),
    otp: Joi.string().required().length(6),
  }),
};

const forgotPassword = {
  body: Joi.object().keys({
    email: Joi.string().required().email(),
  }),
};

const resetPassword = {
  body: Joi.object().keys({
    email: Joi.string().required().email(),
    otp: Joi.string().required().length(6),
    password: Joi.string().required().custom(passwordCustom),
  }),
};

module.exports = {
  register,
  login,
  verifyOtp,
  forgotPassword,
  resetPassword,
};
