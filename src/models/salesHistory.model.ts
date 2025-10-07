import mongoose, { Schema, Document } from "mongoose";

export interface ISalesHistory extends Document {
  productId: string; // Reference to Product
  variantKey: string; // Variant configuration key (e.g., "Blue-M")
  sku: string;
  date: Date;
  quantitySold: number;
  quantityConsumed: number; // For production consumption
  source: "order" | "production" | "manual_adjustment";
  orderId?: string;
  createdAt: Date;
}

const SalesHistorySchema = new Schema<ISalesHistory>(
  {
    productId: {
      type: String,
      required: true,
      index: true,
    },
    variantKey: {
      type: String,
      required: true,
      index: true,
    },
    sku: {
      type: String,
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    quantitySold: {
      type: Number,
      default: 0,
    },
    quantityConsumed: {
      type: Number,
      default: 0,
    },
    source: {
      type: String,
      enum: ["order", "production", "manual_adjustment"],
      default: "order",
    },
    orderId: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for efficient querying
SalesHistorySchema.index({ productId: 1, variantKey: 1, date: -1 });
SalesHistorySchema.index({ sku: 1, date: -1 });

export default mongoose.model<ISalesHistory>("SalesHistory", SalesHistorySchema);

