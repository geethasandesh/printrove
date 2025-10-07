import mongoose, { Schema, Document } from "mongoose";

export interface IPreviewStatus extends Document {
  planningId: mongoose.Types.ObjectId | string;
  status: string; // 'pass' or 'fail'
  reason: string | null;
  createdBy: mongoose.Types.ObjectId | string;
  createdAt: Date;
}

const PreviewStatusSchema: Schema = new Schema({
  planningId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Planning",
    required: true,
  },
  status: {
    type: String,
    enum: ["pass", "fail"],
    required: true,
  },
  reason: {
    type: String,
    default: null,
  },
  createdBy: {
    type: String,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Create a compound index for efficient lookups
PreviewStatusSchema.index({ planningId: 1, createdAt: -1 });

export default mongoose.model<IPreviewStatus>(
  "PreviewStatus",
  PreviewStatusSchema
);
