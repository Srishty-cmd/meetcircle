const Notification = require('../models/Notification');

// Creates in-app notifications. A failure here must never break the action that triggered it.
const notify = async (userIds, message, eventId) => {
  try {
    const ids = [].concat(userIds).filter(Boolean);
    if (!ids.length) return;
    await Notification.insertMany(ids.map((user) => ({ user, message, event: eventId })));
  } catch (err) {
    console.error('Could not create notification:', err.message);
  }
};

module.exports = { notify };
