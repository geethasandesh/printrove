import mongoose, { Document, Schema } from "mongoose";
import { IngestionStatus } from "./purchaseOrder.model";

export interface ITempPurchaseOrder extends Document {
  vendorId: string;
  poNumber: string;
  reference: string;
  date: string;
  expectedDeliveryDate: string;
  address: string;
  items: Array<{
    id: string;
    productId: string;
    quantity: string;
    rate: string;
    amount: string;
  }>;
  ingestionStatus: IngestionStatus;
  syncError?: string;
  created_at: Date;
}

const TempPurchaseOrderSchema = new Schema<ITempPurchaseOrder>(
  {
    vendorId: { type: String, required: true },
    poNumber: { type: String, required: false }, // Made optional
    reference: { type: String },
    date: { type: String, required: true },
    expectedDeliveryDate: { type: String },
    address: { type: String },
    items: [
      {
        id: String,
        productId: String,
        quantity: String,
        rate: String,
        amount: String,
      },
    ],
    ingestionStatus: {
      type: String,
      enum: Object.values(IngestionStatus),
      default: IngestionStatus.INGESTED,
    },
    syncError: { type: String },
    created_at: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

// Add TTL index to automatically delete documents after 24 hours
TempPurchaseOrderSchema.index({ created_at: 1 }, { expireAfterSeconds: 86400 });

const TempPurchaseOrder = mongoose.model<ITempPurchaseOrder>(
  "TempPurchaseOrder",
  TempPurchaseOrderSchema
);

export default TempPurchaseOrder;
