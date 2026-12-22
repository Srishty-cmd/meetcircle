const { rateLimit } = require('express-rate-limit');
const { nodeEnv } = require('../config/env');

// Automated tests (NODE_ENV=test) make many requests from one address.
const skip = () => nodeEnv === 'test';

// General limit for the whole API.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  skip,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' },
});

// Strict limit for login and register to slow down password guessing.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skip,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts, please try again in 15 minutes.' },
});

module.exports = { apiLimiter, authLimiter };
