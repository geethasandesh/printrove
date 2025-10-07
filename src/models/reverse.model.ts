import mongoose, { Document, Schema } from "mongoose";

export enum ReverseReason {
  DAMAGED = "DAMAGED",
  WRONG_ITEM = "WRONG_ITEM",
  DEFECTIVE = "DEFECTIVE",
  UNSATISFIED = "UNSATISFIED",
  OTHER = "OTHER",
}

export enum ReturnStatus {
  INITIATED = "INITIATED",
  APPROVED = "APPROVED",
  RECEIVED = "RECEIVED",
  INSPECTED = "INSPECTED",
  COMPLETED = "COMPLETED",
  REJECTED = "REJECTED",
}

export enum ReverseItemCondition {
  GOOD = "GOOD", // Can be resold as-is
  DAMAGED = "DAMAGED", // Damaged but repairable
  DEFECTIVE = "DEFECTIVE", // Cannot be repaired/resold
  UNOPENED = "UNOPENED", // Original packaging intact
}

export interface IReverseItem extends Document {
  productId: Schema.Types.ObjectId; // Reference to original product
  sku: string;
  productName: string;
  quantity: number;
  returnReason: ReverseReason;
  condition: ReverseItemCondition;
  notes?: string;
  images?: string[];
  inspectionNotes?: string;
  dispositionDecision?: "RESTOCK" | "REPAIR" | "DISPOSE" | "REFURBISH";
  restockBinNumber?: string;
}

export interface IReverseOrder extends Document {
  returnId: string;
  originalOrderId: string; // Reference to original order
  customer: {
    id?: string;
    name: string;
    email: string;
    phone?: string;
  };
  initiatedDate: Date;
  receivedDate?: Date;
  inspectedDate?: Date;
  completedDate?: Date;
  status: ReturnStatus;
  items: IReverseItem[];
  returnManifestId?: string; // Reference to return manifest if part of one
  refundAmount?: number;
  refundProcessed: boolean;
  notes?: string;
  createdBy: string;
  updatedBy: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ReverseItemSchema = new Schema<IReverseItem>({
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  sku: { type: String, required: true },
  productName: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  returnReason: {
    type: String,
    enum: Object.values(ReverseReason),
    required: true,
  },
  condition: {
    type: String,
    enum: Object.values(ReverseItemCondition),
    required: true,
  },
  notes: { type: String },
  images: [{ type: String }],
  inspectionNotes: { type: String },
  dispositionDecision: {
    type: String,
    enum: ["RESTOCK", "REPAIR", "DISPOSE", "REFURBISH"],
  },
  restockBinNumber: { type: String },
});

const ReverseOrderSchema = new Schema<IReverseOrder>(
  {
    returnId: { type: String, required: true, unique: true },
    originalOrderId: { type: String, required: true },
    customer: {
      id: { type: String },
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String },
    },
    initiatedDate: { type: Date, default: Date.now },
    receivedDate: { type: Date },
    inspectedDate: { type: Date },
    completedDate: { type: Date },
    status: {
      type: String,
      enum: Object.values(ReturnStatus),
      default: ReturnStatus.INITIATED,
    },
    items: [ReverseItemSchema],
    returnManifestId: { type: String },
    refundAmount: { type: Number },
    refundProcessed: { type: Boolean, default: false },
    notes: { type: String },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const ReverseOrder = mongoose.model<IReverseOrder>(
  "ReverseOrder",
  ReverseOrderSchema
);

export default ReverseOrder;
