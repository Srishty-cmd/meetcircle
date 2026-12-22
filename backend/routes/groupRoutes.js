const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const {
  getGroups,
  getMessages,
  uploadFileMessage,
  downloadFile,
  deleteMessage,
} = require('../controllers/groupController');
const { protect } = require('../middleware/authMiddleware');
const { requireGroupMember } = require('../middleware/groupAccess');
const { CHAT_DIR } = require('../utils/groupService');

const router = express.Router();

fs.mkdirSync(CHAT_DIR, { recursive: true });

const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'application/pdf': '.pdf',
};

// Files are stored under a random name; the original name is kept only in the database.
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, CHAT_DIR),
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${EXTENSIONS[file.mimetype]}`),
});

const fileFilter = (req, file, cb) => {
  if (EXTENSIONS[file.mimetype]) return cb(null, true);
  return cb(new Error('Invalid file type. Only JPG, PNG, GIF, MP4 and PDF files are allowed.'), false);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 20 * 1024 * 1024, files: 1 } });

router.use(protect);

router.get('/', getGroups);
router.get('/:id/messages', requireGroupMember, getMessages);
router.post('/:id/messages/upload', requireGroupMember, upload.single('file'), uploadFileMessage);
router.get('/:id/files/:filename', requireGroupMember, downloadFile);
router.delete('/:id/messages/:messageId', requireGroupMember, deleteMessage);

module.exports = router;
