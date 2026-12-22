const crypto = require('crypto');
const mongoose = require('mongoose');

// One chat group per event, created automatically with the event.
const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      unique: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    // A closed group (cancelled event) is read-only.
    closed: {
      type: Boolean,
      default: false,
    },
    // Video room name. Unguessable, and only sent to members.
    meetingRoom: {
      type: String,
      default: () => `MeetCircle-${crypto.randomBytes(12).toString('hex')}`,
    },
  },
  { timestamps: true }
);

groupSchema.index({ members: 1 });

module.exports = mongoose.model('Group', groupSchema);
