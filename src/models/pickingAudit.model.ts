import mongoose, { Document, Schema } from "mongoose";

export interface IPickingAudit extends Document {
  pickingId: string;
  eventType: string;
  description: string;
  userId: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

const PickingAuditSchema = new Schema<IPickingAudit>(
  {
    pickingId: {
      type: String,
      required: true,
      ref: "Picking",
    },
    eventType: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    userId: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

const PickingAudit = mongoose.model<IPickingAudit>(
  "PickingAudit",
  PickingAuditSchema
);

export default PickingAudit;
