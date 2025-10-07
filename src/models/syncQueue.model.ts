import mongoose, { Schema, Document } from "mongoose";

export interface ISyncQueue extends Document {
  entityType: "vendor" | "bill" | "purchase_order" | "vendor_credit" | "item";
  entityId: string; // Zoho entity ID (e.g., contact_id, bill_id, etc.)
  operation: "create" | "update" | "sync";
  status: "pending" | "processing" | "failed" | "completed";
  retryCount: number;
  maxRetries: number;
  lastError?: string;
  lastAttemptAt?: Date;
  nextRetryAt?: Date;
  data?: any; // Store the data to be synced
  createdAt: Date;
  updatedAt: Date;
}

const SyncQueueSchema = new Schema<ISyncQueue>(
  {
    entityType: {
      type: String,
      enum: ["vendor", "bill", "purchase_order", "vendor_credit", "item"],
      required: true,
    },
    entityId: {
      type: String,
      required: true,
    },
    operation: {
      type: String,
      enum: ["create", "update", "sync"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "processing", "failed", "completed"],
      default: "pending",
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    lastError: {
      type: String,
    },
    lastAttemptAt: {
      type: Date,
    },
    nextRetryAt: {
      type: Date,
    },
    data: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
SyncQueueSchema.index({ status: 1, nextRetryAt: 1 });
SyncQueueSchema.index({ entityType: 1, entityId: 1 });

export default mongoose.model<ISyncQueue>("SyncQueue", SyncQueueSchema);

