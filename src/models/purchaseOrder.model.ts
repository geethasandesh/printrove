import mongoose, { Schema, Document } from "mongoose";

export enum IngestionStatus {
  INGESTED = "ingested",
  SYNCED = "synced",
  FAILED = "failed",
}

export interface IPurchaseOrder extends Document {
  [key: string]: any; // Allow any fields from Zoho
  ingestionStatus: IngestionStatus;
  syncError?: string;
}

const PurchaseOrderSchema = new Schema<IPurchaseOrder>(
  {
    purchaseorder_id: { type: String, required: true, unique: true },
    vendorId: { type: String, required: true },
    poNumber: { type: String, required: false }, // Made optional
    ingestionStatus: {
      type: String,
      enum: Object.values(IngestionStatus),
      default: IngestionStatus.INGESTED,
    },
    syncError: { type: String },
  },
  {
    timestamps: true,
    strict: false, // Allow any fields to be saved
  }
);

export default mongoose.model<IPurchaseOrder>(
  "PurchaseOrder",
  PurchaseOrderSchema
);
