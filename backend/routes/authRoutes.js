const express = require('express');
const { body } = require('express-validator');
const { registerUser, loginUser, getMe, changePassword } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');

const router = express.Router();

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
const PASSWORD_MESSAGE =
  'Password must be at least 8 characters long, contain an uppercase letter, a lowercase letter, a number, and a special character.';

const emailRule = body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail();

router.post(
  '/register',
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2 to 60 characters'),
    emailRule,
    body('password').matches(PASSWORD_RULE).withMessage(PASSWORD_MESSAGE),
  ],
  validate,
  registerUser
);

router.post(
  '/login',
  [emailRule, body('password').notEmpty().withMessage('Please provide email and password')],
  validate,
  loginUser
);

router.get('/me', protect, getMe);

router.put(
  '/password',
  protect,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').matches(PASSWORD_RULE).withMessage(PASSWORD_MESSAGE),
  ],
  validate,
  changePassword
);

module.exports = router;
