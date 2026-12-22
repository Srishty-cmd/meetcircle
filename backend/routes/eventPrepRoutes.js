const express = require('express');
const { body, param } = require('express-validator');
const {
  getStatus,
  chatPrep,
  savePrep,
  listMine,
  getById,
  updatePrep,
  removePrep,
} = require('../controllers/eventPrepController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { aiLimiter } = require('../middleware/rateLimiters');
const validate = require('../middleware/validate');

const router = express.Router();

const idParam = param('id').isMongoId().withMessage('Invalid id');

const chatRules = [
  body('eventName').isString().trim().isLength({ min: 1, max: 120 }).withMessage('Event name is required (max 120 characters)'),
  body('eventDetails').optional({ values: 'null' }).isString().isLength({ max: 4000 }).withMessage('Details can be at most 4000 characters'),
  body('messages').optional().isArray({ max: 24 }).withMessage('Too many messages in the conversation'),
  body('messages.*.role').optional().isIn(['user', 'assistant']).withMessage('Invalid message role'),
  body('messages.*.content').optional().isString().isLength({ min: 1, max: 8000 }).withMessage('Each message must be 1 to 8000 characters'),
];

const saveRules = [
  body('title').isString().trim().isLength({ min: 1, max: 120 }).withMessage('Title is required (max 120 characters)'),
  body('blueprint').isString().trim().isLength({ min: 1, max: 40000 }).withMessage('Blueprint is required (max 40000 characters)'),
  body('details').optional({ values: 'null' }).isString().isLength({ max: 4000 }).withMessage('Details can be at most 4000 characters'),
  body('linkedEventId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid linked event id'),
];

const updateRules = [
  idParam,
  body('title').optional().isString().trim().isLength({ min: 1, max: 120 }).withMessage('Title must be 1 to 120 characters'),
  body('blueprint').optional().isString().trim().isLength({ min: 1, max: 40000 }).withMessage('Blueprint must be 1 to 40000 characters'),
  body('details').optional({ values: 'null' }).isString().isLength({ max: 4000 }).withMessage('Details can be at most 4000 characters'),
  body('linkedEventId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid linked event id'),
];

router.use(protect);

router.get('/status', authorize('core', 'admin', 'volunteer'), getStatus);
router.post('/chat', authorize('core', 'admin'), aiLimiter, chatRules, validate, chatPrep);
router.post('/save', authorize('core', 'admin'), saveRules, validate, savePrep);
router.get('/mine', authorize('core', 'admin', 'volunteer'), listMine);
router.get('/:id', authorize('core', 'admin', 'volunteer'), [idParam], validate, getById);
router.put('/:id', authorize('core', 'admin'), updateRules, validate, updatePrep);
router.delete('/:id', authorize('core', 'admin'), [idParam], validate, removePrep);

module.exports = router;
