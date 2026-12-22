const { nodeEnv } = require('../config/env');

const notFound = (req, res, next) => {
  res.status(404);
  next(new Error(`Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  let message = err.message || 'Server error';

  if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid id';
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.code === 11000) {
    status = 400;
    message = 'Duplicate value: that record already exists';
  } else if (err.name === 'MulterError') {
    status = 400;
  }

  if (status === 500 && nodeEnv === 'production') {
    message = 'Server error';
  }

  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({ message });
};

module.exports = { notFound, errorHandler };
