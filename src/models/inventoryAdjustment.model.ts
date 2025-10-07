import mongoose, { Document, Schema } from "mongoose";

export interface IInventoryAdjustment extends Document {
  productId: string;
  binNumber: string;     // MongoDB ID of bin
  binName: string;       // Display name of bin
  oldQty: number;
  newQty: number;
  reason: string;
  type: 'MANUAL' | 'CYCLE_COUNT';
  adjustedBy: string;
  adjustedAt: Date;
  isDeleted: boolean;
}

const InventoryAdjustmentSchema = new Schema<IInventoryAdjustment>({
  productId: {
    type: String,
    required: true,
    ref: 'ProductItem'
  },
  binNumber: {
    type: String,
    required: true,
    ref: 'Bin'
  },
  binName: {
    type: String,
    required: true
  },
  oldQty: {
    type: Number,
    required: true
  },
  newQty: {
    type: Number,
    required: true
  },
  reason: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['MANUAL', 'CYCLE_COUNT'],
    required: true
  },
  adjustedBy: {
    type: String,
    required: true
  },
  adjustedAt: {
    type: Date,
    default: Date.now
  },
  isDeleted: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

export default mongoose.model<IInventoryAdjustment>("InventoryAdjustment", InventoryAdjustmentSchema);