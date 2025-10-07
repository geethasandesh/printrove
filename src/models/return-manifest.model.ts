import mongoose, { Schema, Document } from "mongoose";
import { generateSequentialId } from "../utils/idGenerator";

interface IPODetail {
  poDate: Date;
  poNumber: string;
  referenceNumber: string;
}

export interface IReturnManifest extends Document {
  returnId: string;
  trackingNumber: string;
  poDetails: IPODetail[];
  status: "Pending" | "In Transit" | "Received" | "Processed";
  isDeleted: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date;
  updatedBy?: string;
  receivedAt?: Date;
  receivedBy?: string;
  processedAt?: Date;
  processedBy?: string;
}

const ReturnManifestSchema = new Schema(
  {
    returnId: { type: String, required: true, unique: true },
    trackingNumber: { type: String, required: true },
    poDetails: [
      {
        poDate: { type: Date, required: true },
        poNumber: { type: String, required: true },
        referenceNumber: { type: String, required: true },
      },
    ],
    status: {
      type: String,
      enum: ["Pending", "In Transit", "Received", "Processed"],
      default: "Pending",
    },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: String, required: true },
    updatedBy: { type: String },
    receivedAt: { type: Date },
    receivedBy: { type: String },
    processedAt: { type: Date },
    processedBy: { type: String },
  },
  { timestamps: true }
);

// Pre-save hook to generate returnId if not provided
ReturnManifestSchema.pre("save", async function (next) {
  if (!this.returnId) {
    try {
      // Generate a sequential ID with format R#2024-0001
      const year = new Date().getFullYear();
      const prefix = `R#${year}-`;
      const sequentialId = await generateSequentialId("return", prefix, 4);
      this.returnId = sequentialId;
      next();
    } catch (error) {
      next(error as Error);
    }
  } else {
    next();
  }
});

export default mongoose.model<IReturnManifest>(
  "ReturnManifest",
  ReturnManifestSchema
);
