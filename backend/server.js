const express = require('express');
const http = require('http');
const fs = require('fs');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const { port, clientUrl, nodeEnv } = require('./config/env');
const connectDB = require('./config/db');
const eventRoutes = require('./routes/eventRoutes');
const authRoutes = require('./routes/authRoutes');
const eventPrepRoutes = require('./routes/eventPrepRoutes');
const groupRoutes = require('./routes/groupRoutes');
const adminRoutes = require('./routes/adminRoutes');
const Message = require('./models/Message');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { apiLimiter, authLimiter } = require('./middleware/rateLimiters');

connectDB();

// Make sure the upload folder exists on a fresh clone.
const uploadsDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: clientUrl,
    methods: ['GET', 'POST'],
  },
});

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: clientUrl, exposedHeaders: ['X-Total-Count', 'X-Page', 'X-Total-Pages'] }));
app.use(express.json({ limit: '1mb' }));
if (nodeEnv !== 'test') app.use(morgan('dev'));
app.use('/uploads', express.static(uploadsDir));

app.get('/', (req, res) => {
  res.json({ message: 'Community Event Platform API is running' });
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/events', eventRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/event-prep', eventPrepRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFound);
app.use(errorHandler);

// NOTE: socket events are secured in Phase 5 (JWT handshake and membership checks).
io.on('connection', (socket) => {
  socket.on('joinRoom', (groupId) => {
    socket.join(groupId);
  });

  socket.on('sendMessage', async (data) => {
    try {
      if (data.fileUrl) { // if the message was uploaded via REST as a file, we just emit it
        io.to(data.groupId).emit('message', data);
      } else {
        const { groupId, sender, text } = data;
        const newMsg = await Message.create({
          groupId,
          sender,
          text,
        });
        const populatedMsg = await Message.findById(newMsg._id).populate('sender', 'name email role');
        io.to(groupId).emit('message', populatedMsg);
      }
    } catch (err) {
      console.error(err);
    }
  });

  socket.on('messageDeleted', (data) => {
    io.to(data.groupId).emit('messageDeleted', data.messageId);
  });

  socket.on('memberRemoved', (data) => {
    io.to(data.groupId).emit('memberRemoved', data.memberId);
  });

  socket.on('disconnect', () => {
    // disconnected
  });
});

server.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
