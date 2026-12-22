// Lets controllers talk to connected sockets without importing server.js.
let io = null;

const setIo = (instance) => {
  io = instance;
};

const room = (groupId) => `group:${groupId}`;

const emitToGroup = (groupId, event, payload) => {
  if (io) io.to(room(groupId)).emit(event, payload);
};

// Removes a user's sockets from a group's room so they stop receiving messages at once.
const kickUserFromGroup = async (groupId, userId) => {
  if (!io) return;
  const sockets = await io.in(room(groupId)).fetchSockets();
  sockets
    .filter((s) => String(s.data.userId) === String(userId))
    .forEach((s) => {
      s.leave(room(groupId));
      s.emit('removedFromGroup', { groupId: String(groupId) });
    });
};

module.exports = { setIo, room, emitToGroup, kickUserFromGroup };
