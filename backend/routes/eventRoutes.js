const express = require('express');
const { body, param } = require('express-validator');
const {
  createEvent,
  getEvents,
  getEventById,
  getJoinedEvents,
  getMyEvents,
  getManagedEvents,
  joinEvent,
  leaveEvent,
  updateEvent,
  deleteEvent,
  removeParticipant,
  downloadCalendar,
} = require('../controllers/eventController');
const {
  applyVolunteer,
  listRegistrations,
  reviewVolunteer,
  markAttendance,
  exportCsv,
} = require('../controllers/registrationController');
const { protect, optionalAuth, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { EVENT_CATEGORIES } = require('../utils/constants');

const router = express.Router();

const DAY_MS = 24 * 60 * 60 * 1000;

const idParam = (name) => param(name).isMongoId().withMessage('Invalid id');

const eventFields = (isCreate) => {
  const opt = (chain) => (isCreate ? chain : chain.optional());
  return [
    opt(body('title')).trim().isLength({ min: 3, max: 120 }).withMessage('Title must be 3 to 120 characters'),
    opt(body('description')).trim().isLength({ min: 1, max: 5000 }).withMessage('Description is required (max 5000 characters)'),
    opt(body('location')).trim().isLength({ min: 1, max: 200 }).withMessage('Location is required (max 200 characters)'),
    opt(body('category')).isIn(EVENT_CATEGORIES).withMessage(`Category must be one of: ${EVENT_CATEGORIES.join(', ')}`),
    opt(body('date')).isISO8601().withMessage('A valid date is required'),
    body('endDate').optional({ values: 'falsy' }).isISO8601().withMessage('End date is not valid'),
    body('capacity').optional({ values: 'null' }).isInt({ min: 1, max: 10000 }).withMessage('Capacity must be 1 to 10000').toInt(),
    body('status').optional().isIn(['draft', 'published', 'cancelled']).withMessage('Invalid status'),
    body('date').optional().custom((value, { req }) => {
      if (req.method === 'POST' && new Date(value) < new Date(Date.now() - DAY_MS)) {
        throw new Error('Event date cannot be in the past');
      }
      return true;
    }),
    body('endDate').optional({ values: 'falsy' }).custom((value, { req }) => {
      const start = req.body.date;
      if (start && new Date(value) < new Date(start)) {
        throw new Error('End date cannot be before the start date');
      }
      return true;
    }),
  ];
};

// Public
router.get('/', optionalAuth, getEvents);

// Logged-in lists (must come before '/:id')
router.get('/my-events', protect, getMyEvents);
router.get('/joined-events', protect, getJoinedEvents);
router.get('/managed', protect, authorize('core', 'admin'), getManagedEvents);

router.get('/:id/calendar.ics', [idParam('id')], validate, downloadCalendar);
router.get('/:id', optionalAuth, [idParam('id')], validate, getEventById);

router.post('/create', protect, authorize('core', 'admin'), eventFields(true), validate, createEvent);
router.post('/join/:eventId', protect, [idParam('eventId')], validate, joinEvent);
router.post('/:eventId/register', protect, [idParam('eventId')], validate, joinEvent);
router.delete('/:id/registration', protect, [idParam('id')], validate, leaveEvent);

router.put('/:id', protect, authorize('core', 'admin'), [idParam('id'), ...eventFields(false)], validate, updateEvent);
router.delete('/:id', protect, authorize('core', 'admin'), [idParam('id')], validate, deleteEvent);
router.delete(
  '/:eventId/participants/:participantId',
  protect,
  authorize('core', 'admin'),
  [idParam('eventId'), idParam('participantId')],
  validate,
  removeParticipant
);

// Volunteers and attendance
router.post('/:id/volunteer', protect, authorize('volunteer'), [idParam('id')], validate, applyVolunteer);
router.get('/:id/registrations', protect, authorize('core', 'admin'), [idParam('id')], validate, listRegistrations);
router.get('/:id/attendees.csv', protect, authorize('core', 'admin'), [idParam('id')], validate, exportCsv);
router.patch(
  '/:id/registrations/:userId/review',
  protect,
  authorize('core', 'admin'),
  [idParam('id'), idParam('userId'), body('status').isIn(['confirmed', 'rejected']).withMessage('Status must be confirmed or rejected')],
  validate,
  reviewVolunteer
);
router.patch(
  '/:id/registrations/:userId/attendance',
  protect,
  authorize('core', 'admin'),
  [idParam('id'), idParam('userId'), body('attended').isBoolean().withMessage('attended must be true or false').toBoolean()],
  validate,
  markAttendance
);

module.exports = router;
