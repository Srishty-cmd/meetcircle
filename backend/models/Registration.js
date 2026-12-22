const mongoose = require('mongoose');
const { REGISTRATION_TYPES, REGISTRATION_STATUSES } = require('../utils/constants');

const registrationSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: REGISTRATION_TYPES,
      default: 'participant',
    },
    status: {
      type: String,
      enum: REGISTRATION_STATUSES,
      default: 'confirmed',
    },
    attended: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// A user has at most one registration per event.
registrationSchema.index({ event: 1, user: 1 }, { unique: true });
registrationSchema.index({ user: 1, status: 1 });

module.exports = mongoose.model('Registration', registrationSchema);
