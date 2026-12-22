const fs = require('fs');
const path = require('path');
const Group = require('../models/Group');
const Message = require('../models/Message');
const { emitToGroup, kickUserFromGroup } = require('./socketHub');

const CHAT_DIR = path.join(__dirname, '..', 'uploads', 'chat');

const ensureGroupForEvent = (event) =>
  Group.findOneAndUpdate(
    { event: event._id },
    {
      $setOnInsert: {
        name: event.title,
        description: `Chat for ${event.title}`,
        createdBy: event.createdBy,
        members: [event.createdBy],
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

const addMemberToEventGroup = async (event, userId) => {
  const group = await ensureGroupForEvent(event);
  await Group.updateOne({ _id: group._id }, { $addToSet: { members: userId } });
};

// The event creator always stays in their own group.
const removeMemberFromEventGroup = async (eventId, userId) => {
  const group = await Group.findOne({ event: eventId });
  if (!group || String(group.createdBy) === String(userId)) return;
  await Group.updateOne({ _id: group._id }, { $pull: { members: userId } });
  emitToGroup(group._id, 'memberRemoved', { groupId: String(group._id), memberId: String(userId) });
  await kickUserFromGroup(group._id, userId);
};

const closeEventGroup = (eventId) => Group.updateOne({ event: eventId }, { $set: { closed: true } });

const unlinkChatFile = (fileUrl) => {
  if (!fileUrl) return;
  const file = path.join(CHAT_DIR, path.basename(fileUrl));
  fs.unlink(file, () => {});
};

const deleteEventGroup = async (eventId) => {
  const group = await Group.findOne({ event: eventId });
  if (!group) return;
  const files = await Message.find({ groupId: group._id, fileUrl: { $ne: null } }).select('fileUrl').lean();
  files.forEach((m) => unlinkChatFile(m.fileUrl));
  await Message.deleteMany({ groupId: group._id });
  await Group.deleteOne({ _id: group._id });
};

module.exports = {
  CHAT_DIR,
  ensureGroupForEvent,
  addMemberToEventGroup,
  removeMemberFromEventGroup,
  closeEventGroup,
  deleteEventGroup,
  unlinkChatFile,
};
