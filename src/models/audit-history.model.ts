import mongoose, { Schema, Document } from "mongoose";

export interface IAuditHistory extends Document {
  entityType: string; // "planning", "batch", "picking", etc.
  entityId: string; // ID of the entity being audited
  uid?: string; // Optional UID field for entities that have this
  orderId?: string; // Optional orderId for entities linked to orders
  action: string; // "created", "updated", "status_changed", etc.
  oldValue?: any; // Previous state or value
  newValue?: any; // New state or value
  message?: string; // Human-readable description of the change
  changedBy: string; // User ID who made the change
  createdAt: Date;
}

const AuditHistorySchema = new Schema(
  {
    entityType: {
      type: String,
      required: true,
      index: true,
    },
    entityId: {
      type: String,
      required: true,
      index: true,
    },
    uid: {
      type: String,
      index: true,
    },
    orderId: {
      type: String,
      index: true,
    },
    action: {
      type: String,
      required: true,
    },
    oldValue: Schema.Types.Mixed,
    newValue: Schema.Types.Mixed,
    message: String,
    changedBy: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Create compound indexes for common query patterns
AuditHistorySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
AuditHistorySchema.index({ uid: 1, createdAt: -1 });
AuditHistorySchema.index({ orderId: 1, createdAt: -1 });

export default mongoose.model<IAuditHistory>(
  "AuditHistory",
  AuditHistorySchema
);
