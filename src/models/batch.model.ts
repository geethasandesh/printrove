import mongoose, { Schema, Document } from "mongoose";

export interface IMerchantRef {
  id: string;
  name: string;
}

export interface IOrderRef {
  id: string;
  name: string;
}

export interface IBatch extends Document {
  batchNumber: string;
  type: "RUSH" | "OUTSOURCED" | "IN-HOUSE NON TSHIRT";
  merchants: Array<{
    id: string;
    name: string;
  }>;
  orderIds: Array<{
    id: string;
    name: string;
  }>;
  dtgCount: number;
  dtfCount: number;
  toPick: number; // Add this
  toPrint: number; // Add this
  toQc: number; // Add this
  fromDate: Date;
  toDate: Date;
  batchStatus: string;
  isDeleted: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  isEligibleForPicking: boolean;
  pickingEligibilityMarkedBy?: string;
  pickingEligibilityMarkedAt?: Date;
}

const BatchSchema = new Schema(
  {
    batchNumber: { type: String, required: true, unique: true },
    type: {
      type: String,
      required: false,
      default: "",
    },
    merchants: [
      {
        id: { type: String, required: true },
        name: { type: String, required: true },
      },
    ],
    orderIds: [
      {
        id: { type: String, required: true },
        name: { type: String, required: true },
      },
    ],
    fromDate: { type: Date, required: true },
    toDate: { type: Date, required: true },
    batchStatus: {
      type: String,
      default: "Planning",
    },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: String, required: false },
    updatedBy: { type: String, required: false },
    dtgCount: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "DTG count must be an integer",
      },
    },
    dtfCount: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "DTF count must be an integer",
      },
    },
    toPick: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "To Pick count must be an integer",
      },
    },
    toPrint: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "To Print count must be an integer",
      },
    },
    toQc: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "To QC count must be an integer",
      },
    },
    isEligibleForPicking: {
      type: Boolean,
      default: false,
    },
    pickingEligibilityMarkedBy: {
      type: String,
    },
    pickingEligibilityMarkedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

export default mongoose.model<IBatch>("Batch", BatchSchema);
