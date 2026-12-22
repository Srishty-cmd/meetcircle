const Notification = require('../models/Notification');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/notifications  -> { unread, items: latest 30 }
const list = asyncHandler(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ _id: -1 }).limit(30).lean(),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.status(200).json({ unread, items });
});

// PATCH /api/notifications/read-all
const readAll = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.status(200).json({ message: 'All notifications marked as read' });
});

// PATCH /api/notifications/:id/read  (own notifications only)
const readOne = asyncHandler(async (req, res) => {
  const result = await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  if (!result.matchedCount) return res.status(404).json({ message: 'Notification not found' });
  res.status(200).json({ message: 'Marked as read' });
});

module.exports = { list, readAll, readOne };
