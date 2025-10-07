import mongoose, { Schema, Document } from "mongoose";

export const PLANNING_STATUSES = [
  "Received",
  "Picking",
  "Printing",
  "Preview",
  "QC",
  "Kiting",
  "Packing",
  "Dispatch",
] as const;

type PlanningStatus = (typeof PLANNING_STATUSES)[number];

export interface IPlanning extends Document {
  planId: string;
  uid: string;
  batchId: string;
  orderId: string;
  orderReadableId: string;
  product: {
    id: string;
    name: string;
  };
  planningStatus: PlanningStatus;
  isDeleted: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  binNumber?: string;
  kittedBy?: string;
  kittedAt?: Date;
  packedBy?: string;
  packedAt?: Date;
}

const PlanningSchema = new Schema(
  {
    planId: { type: String, required: true, unique: true },
    uid: { type: String, required: true, unique: true },
    batchId: { type: String, required: false },
    orderId: { type: String, required: true },
    product: {
      id: { type: String, required: true },
      name: { type: String, required: true },
    },
    planningStatus: {
      type: String,
      enum: PLANNING_STATUSES,
      default: "Received",
    },
    isDeleted: { type: Boolean, default: false },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
    binNumber: { type: String },
    kittedBy: { type: Schema.Types.ObjectId, ref: "User" },
    kittedAt: { type: Date },
    packedBy: { type: Schema.Types.ObjectId, ref: "User" },
    packedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model<IPlanning>("Planning", PlanningSchema);
