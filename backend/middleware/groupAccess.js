const mongoose = require('mongoose');
const Group = require('../models/Group');

// A user may use a group if they are a member. Admins may use every group.
const isGroupMember = (group, user) =>
  user.role === 'admin' || group.members.some((m) => String(m) === String(user._id));

// The event owner and admins moderate a group (delete messages).
const isGroupModerator = (group, user) =>
  user.role === 'admin' || String(group.createdBy) === String(user._id);

// Loads the group named by :id into req.group, or rejects non-members.
// Runs before file uploads so outsiders can never write to disk.
const requireGroupMember = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid group id' });
    }
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!isGroupMember(group, req.user)) {
      return res.status(403).json({ message: 'You are not a member of this group' });
    }
    req.group = group;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { requireGroupMember, isGroupMember, isGroupModerator };
