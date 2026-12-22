const express = require('express');
const { param } = require('express-validator');
const { list, readAll, readOne } = require('../controllers/notificationController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect);
router.get('/', list);
router.patch('/read-all', readAll);
router.patch('/:id/read', [param('id').isMongoId().withMessage('Invalid id')], validate, readOne);

module.exports = router;
