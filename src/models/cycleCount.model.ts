import mongoose, { Schema, Document } from "mongoose";

export interface CycleCountDocument extends Document {
  cycleNumber: number;
  status: "pending" | "in-progress" | "completed";
  sampleSize: number;
  startDate: Date;
  completedDate?: Date;
  createdBy: string;
  completedBy?: string;
  productsToCount: Array<{
    productId: mongoose.Types.ObjectId;
    variantId: string;
    sku: string;
    expectedInventory: {
      committed: number;
      available: number;
      unavailable: number;
      onHand: number;
    };
    verified: boolean;
    verifiedInventory?: {
      committed: number;
      available: number;
      unavailable: number;
      onHand: number;
    };
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryDataSchema = new Schema(
  {
    committed: { type: Number, required: true },
    available: { type: Number, required: true },
    unavailable: { type: Number, required: true },
    onHand: { type: Number, required: true },
  },
  { _id: false }
);

const ProductToCountSchema = new Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    variantId: { type: String, required: true },
    sku: { type: String, required: true },
    expectedInventory: {
      type: InventoryDataSchema,
      required: true,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    verifiedInventory: {
      type: InventoryDataSchema,
    },
  },
  { _id: false }
);

const CycleCountSchema = new Schema<CycleCountDocument>(
  {
    cycleNumber: { type: Number, required: true },
    status: {
      type: String,
      required: true,
      enum: ["pending", "in-progress", "completed"],
      default: "pending",
    },
    sampleSize: { type: Number, required: true },
    startDate: { type: Date, default: Date.now },
    completedDate: { type: Date },
    createdBy: { type: String, required: true },
    completedBy: { type: String },
    productsToCount: [ProductToCountSchema],
  },
  { timestamps: true }
);

const CycleCountModel = mongoose.model<CycleCountDocument>(
  "CycleCount",
  CycleCountSchema
);

export default CycleCountModel;
