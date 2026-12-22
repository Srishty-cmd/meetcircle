const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Group = require('../models/Group');
const Message = require('../models/Message');
const { jwtSecret } = require('../config/env');
const { room } = require('../utils/socketHub');
const { isGroupMember } = require('../middleware/groupAccess');

const MAX_TEXT = 2000;
const RATE_WINDOW_MS = 10 * 1000;
const RATE_MAX = 8;

const attachChat = (io) => {
  // Every connection must present a valid token. The user comes from the token, never from the client.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Unauthorized'));
      const decoded = jwt.verify(token, jwtSecret);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) return next(new Error('Unauthorized'));
      socket.data.userId = String(user._id);
      socket.data.user = user;
      return next();
    } catch (err) {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const sentAt = [];

    const tooFast = () => {
      const now = Date.now();
      while (sentAt.length && now - sentAt[0] > RATE_WINDOW_MS) sentAt.shift();
      if (sentAt.length >= RATE_MAX) return true;
      sentAt.push(now);
      return false;
    };

    socket.on('joinRoom', async (groupId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        if (!mongoose.Types.ObjectId.isValid(groupId)) return reply({ ok: false, message: 'Invalid group' });
        const group = await Group.findById(groupId);
        if (!group) return reply({ ok: false, message: 'Group not found' });
        // Membership is read from the database each time the room is joined.
        if (!isGroupMember(group, socket.data.user)) {
          return reply({ ok: false, message: 'You are not a member of this group' });
        }
        socket.join(room(groupId));
        return reply({ ok: true });
      } catch (err) {
        return reply({ ok: false, message: 'Could not join the chat' });
      }
    });

    socket.on('leaveRoom', (groupId) => {
      if (typeof groupId === 'string') socket.leave(room(groupId));
    });

    socket.on('sendMessage', async (data, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const groupId = data?.groupId;
        const text = typeof data?.text === 'string' ? data.text.trim() : '';
        if (!mongoose.Types.ObjectId.isValid(groupId)) return reply({ ok: false, message: 'Invalid group' });
        if (!text || text.length > MAX_TEXT) {
          return reply({ ok: false, message: `Message must be 1 to ${MAX_TEXT} characters` });
        }
        // Only sockets that passed the membership check in joinRoom are in the room.
        if (!socket.rooms.has(room(groupId))) return reply({ ok: false, message: 'Join the chat first' });
        if (tooFast()) return reply({ ok: false, message: 'You are sending messages too quickly' });

        const group = await Group.findById(groupId).select('closed').lean();
        if (!group) return reply({ ok: false, message: 'Group not found' });
        if (group.closed) return reply({ ok: false, message: 'This chat is closed' });

        const created = await Message.create({ groupId, sender: socket.data.userId, text });
        const populated = await Message.findById(created._id).populate('sender', 'name email role').lean();
        io.to(room(groupId)).emit('message', populated);
        return reply({ ok: true });
      } catch (err) {
        return reply({ ok: false, message: 'Message could not be sent' });
      }
    });
  });
};

module.exports = attachChat;
