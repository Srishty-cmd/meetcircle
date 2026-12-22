const mongoose = require('mongoose');
const { EVENT_CATEGORIES, EVENT_STATUSES } = require('../utils/constants');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    // Start date of the event.
    date: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: EVENT_CATEGORIES,
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    // Confirmed participant seats in use. Changed only with atomic $inc updates.
    seatsTaken: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: EVENT_STATUSES,
      default: 'published',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ status: 1, date: 1 });
eventSchema.index({ createdBy: 1 });

module.exports = mongoose.model('Event', eventSchema);
