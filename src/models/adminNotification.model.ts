import mongoose, { Schema, Document } from "mongoose";

export interface IAdminNotification extends Document {
  type:
    | "sync_failure"
    | "sync_retry_exhausted"
    | "system_error"
    | "warning"
    | "info";
  title: string;
  message: string;
  severity: "low" | "medium" | "high" | "critical";
  isRead: boolean;
  relatedEntity?: {
    type: string;
    id: string;
  };
  metadata?: any;
  createdAt: Date;
  readAt?: Date;
}

const AdminNotificationSchema = new Schema<IAdminNotification>(
  {
    type: {
      type: String,
      enum: [
        "sync_failure",
        "sync_retry_exhausted",
        "system_error",
        "warning",
        "info",
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    relatedEntity: {
      type: {
        type: String,
      },
      id: {
        type: String,
      },
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
AdminNotificationSchema.index({ isRead: 1, createdAt: -1 });
AdminNotificationSchema.index({ type: 1, severity: 1 });

export default mongoose.model<IAdminNotification>(
  "AdminNotification",
  AdminNotificationSchema
);

