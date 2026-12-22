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

// AI calls cost money, so each signed-in user gets a small hourly budget.
const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  skip,
  keyGenerator: (req) => String(req.user?._id || 'anonymous'),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'AI request limit reached (20 per hour). Please try again later.' },
});

module.exports = { apiLimiter, authLimiter, aiLimiter };
