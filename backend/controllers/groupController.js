const fs = require('fs');
const path = require('path');
const Group = require('../models/Group');
const Message = require('../models/Message');
const asyncHandler = require('../utils/asyncHandler');
const { isGroupModerator } = require('../middleware/groupAccess');
const { emitToGroup } = require('../utils/socketHub');
const { CHAT_DIR, unlinkChatFile } = require('../utils/groupService');

const FILE_NAME_RULE = /^[a-f0-9-]{36}\.(jpg|png|gif|mp4|pdf)$/;

const toGroupJson = (group, user) => ({
  _id: group._id,
  name: group.name,
  description: group.description,
  event: group.event,
  closed: group.closed,
  members: group.members,
  canModerate: isGroupModerator(group, user),
  meetingRoom: group.meetingRoom,
});

// Groups the user belongs to (admins see all groups).
const getGroups = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { members: req.user._id };
  const groups = await Group.find(filter)
    .populate('event', 'title date status')
    .populate('members', 'name role')
    .sort({ updatedAt: -1 });
  res.status(200).json(groups.map((g) => ({ ...toGroupJson(g, req.user), event: g.event })));
});

// GET /api/groups/:id/messages?before=<messageId>&limit=50   (oldest first in the result)
const getMessages = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const filter = { groupId: req.group._id };
  if (req.query.before && /^[a-f0-9]{24}$/.test(req.query.before)) {
    filter._id = { $lt: req.query.before };
  }
  const messages = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(limit)
    .populate('sender', 'name email role')
    .lean();
  res.status(200).json(messages.reverse());
});

// File type check by content, because the browser-supplied MIME type can be faked.
const detectFileType = (file) => {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(12);
  fs.readSync(fd, buf, 0, 12, 0);
  fs.closeSync(fd);
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image';
  if (buf.slice(0, 3).toString() === 'GIF') return 'image';
  if (buf.slice(4, 8).toString() === 'ftyp') return 'video';
  if (buf.slice(0, 5).toString() === '%PDF-') return 'pdf';
  return null;
};

// POST /api/groups/:id/messages/upload
const uploadFileMessage = asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

  const stored = path.join(CHAT_DIR, req.file.filename);
  if (req.group.closed) {
    fs.unlink(stored, () => {});
    return res.status(400).json({ message: 'This chat is closed' });
  }

  const fileType = detectFileType(stored);
  if (!fileType) {
    fs.unlink(stored, () => {});
    return res.status(400).json({ message: 'The file content does not match an allowed type (JPG, PNG, GIF, MP4, PDF).' });
  }

  const message = await Message.create({
    groupId: req.group._id,
    sender: req.user._id,
    text: '',
    fileUrl: `/api/groups/${req.group._id}/files/${req.file.filename}`,
    fileType,
    originalFileName: path.basename(req.file.originalname).slice(0, 120),
  });

  const populated = await Message.findById(message._id).populate('sender', 'name email role').lean();
  emitToGroup(req.group._id, 'message', populated);
  res.status(201).json(populated);
});

// GET /api/groups/:id/files/:filename  - only members, only files that belong to this group.
const downloadFile = asyncHandler(async (req, res) => {
  const { filename } = req.params;
  if (!FILE_NAME_RULE.test(filename)) return res.status(400).json({ message: 'Invalid file name' });

  const owner = await Message.exists({
    groupId: req.group._id,
    fileUrl: `/api/groups/${req.group._id}/files/${filename}`,
  });
  if (!owner) return res.status(404).json({ message: 'File not found' });

  res.sendFile(path.join(CHAT_DIR, filename), (err) => {
    if (err && !res.headersSent) res.status(404).json({ message: 'File not found' });
  });
});

// DELETE /api/groups/:id/messages/:messageId  - event owner or admin
const deleteMessage = asyncHandler(async (req, res) => {
  if (!isGroupModerator(req.group, req.user)) {
    return res.status(403).json({ message: 'Only the event owner or an admin can delete messages' });
  }
  const { messageId } = req.params;
  if (!/^[a-f0-9]{24}$/.test(messageId)) return res.status(400).json({ message: 'Invalid message id' });

  const message = await Message.findOneAndDelete({ _id: messageId, groupId: req.group._id });
  if (!message) return res.status(404).json({ message: 'Message not found in this group' });

  unlinkChatFile(message.fileUrl);
  emitToGroup(req.group._id, 'messageDeleted', { groupId: String(req.group._id), messageId });
  res.status(200).json({ message: 'Message deleted successfully', messageId });
});

module.exports = { getGroups, getMessages, uploadFileMessage, downloadFile, deleteMessage };
