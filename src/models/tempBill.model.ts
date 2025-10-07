import mongoose, { Document, Schema } from "mongoose";
import { IngestionStatus } from "./purchaseOrder.model";

export interface ITempBill extends Document {
  vendorId: string;
  purchaseOrders: string[];
  reference: string;
  billDate: Date;
  dueDate: Date;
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

const TempBillSchema = new Schema<ITempBill>({
  vendorId: { type: String, required: true },
  purchaseOrders: [String],
  reference: String,
  billDate: Date,
  dueDate: Date,
  items: [{
    id: String,
    productId: String,
    quantity: String,
    rate: String,
    amount: String
  }],
  ingestionStatus: {
    type: String,
    enum: Object.values(IngestionStatus),
    default: IngestionStatus.INGESTED
  },
  syncError: String,
  created_at: { type: Date, default: Date.now }
});

export default mongoose.model<ITempBill>("TempBill", TempBillSchema);