import mongoose, { Schema, Document } from "mongoose";

export interface IProductToPick {
  productId: string;
  productName: string;
  variant: string; // Format like "White - M"
  qty: number;
  sku?: string; // Optional SKU field
}

export enum PickingStatus {
  PENDING = "PENDING",
  COMPLETED = "COMPLETED",
}

export interface IPicking extends Document {
  batchId: mongoose.Types.ObjectId;
  batchName: string;
  date: Date;
  toPick: number;
  productsToPick: IProductToPick[];
  status: PickingStatus;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  partialFulfillment?: boolean; // <-- Add this line
}

const ProductToPickSchema = new Schema(
  {
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    variant: { type: String, required: false },
    qty: { type: Number, required: true, min: 1 },
    sku: { type: String, required: false },
  },
  { _id: false }
);

const PickingSchema = new Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      unique: true,
    },
    batchName: { type: String, required: true },
    date: { type: Date, default: Date.now },
    toPick: { type: Number, required: true, min: 0 },
    productsToPick: [ProductToPickSchema],
    status: {
      type: String,
      enum: Object.values(PickingStatus),
      default: PickingStatus.PENDING,
      required: true,
    },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
    partialFulfillment: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model<IPicking>("Picking", PickingSchema);
