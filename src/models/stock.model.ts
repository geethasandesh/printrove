import mongoose, { Document, Schema } from "mongoose";

export interface IStock extends Document {
  productId: string;
  binNumber: string; // Will store MongoDB ID of bin
  binName: string; // Will store display name of bin
  qty: number;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  lastUpdatedAt: Date;
  isDeleted: boolean;
}

const StockSchema = new Schema<IStock>({
  productId: {
    type: String,
    required: true,
  },
  binNumber: {
    type: String,
    required: true,
    ref: "Bin", // Reference to Bin model
  },
  binName: {
    type: String,
    required: true,
  },
  qty: {
    type: Number,
    required: true,
    default: 0,
  },
  createdBy: {
    type: String,
    required: true,
  },
  updatedBy: {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  lastUpdatedAt: {
    type: Date,
    default: Date.now,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
});

// Compound index for faster lookups on product+bin combinations
StockSchema.index({ productId: 1, binNumber: 1 });

export default mongoose.model<IStock>("Stock", StockSchema);
