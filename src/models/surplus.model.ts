// src/models/surplus.model.ts

import mongoose, { Document, Schema } from "mongoose";

export interface ISurplus extends Document {
  pickingId: string;
  productId: string;
  productName: string;
  sku: string;
  variant: string;
  quantity: number;
  reason: string;
  sourceOrderId: string;
  targetBinId?: string;
  status: "PENDING_PUTBACK" | "PUTBACK_COMPLETE";
  isDeleted: boolean;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const SurplusSchema = new Schema<ISurplus>(
  {
    pickingId: { type: String, required: false },
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    variant: { type: String, required: true },
    quantity: { type: Number, required: true },
    reason: { type: String, required: true },
    sourceOrderId: { type: String, required: true },
    targetBinId: { type: String },
    status: {
      type: String,
      enum: ["PENDING_PUTBACK", "PUTBACK_COMPLETE"],
      default: "PENDING_PUTBACK",
    },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

const Surplus = mongoose.model<ISurplus>("Surplus", SurplusSchema);

export default Surplus;
