const mongoose = require("mongoose");

const linkSchema = new mongoose.Schema(
  {
    originalUrl: {
      type: String,
      required: true,
      maxlength: 2048,
      trim: true
    },
    shortCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      minlength: 3,
      maxlength: 32,
      match: /^[a-zA-Z0-9_-]+$/
    },
    clicks: {
      type: Number,
      default: 0,
      min: 0
    },
    lastClickedAt: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

linkSchema.index({ createdAt: -1 });
linkSchema.index({ clicks: -1 });

module.exports = mongoose.models.Link || mongoose.model("Link", linkSchema);
