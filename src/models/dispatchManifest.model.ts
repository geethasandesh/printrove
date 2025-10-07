import mongoose, { Schema, Document } from "mongoose";

export interface IDispatchManifest extends Document {
  manifestId: string;
  pickupPerson: string;
  pickupPersonNumber: string;
  shippingCompany: string;
  orderIds: string[];
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "CANCELLED";
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}

const DispatchManifestSchema: Schema = new Schema(
  {
    manifestId: {
      type: String,
      required: true,
      unique: true,
    },
    pickupPerson: {
      type: String,
      required: true,
    },
    pickupPersonNumber: {
      type: String,
      required: true,
    },
    shippingCompany: {
      type: String,
      required: true,
    },
    orderIds: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "COMPLETED", "CANCELLED"],
      default: "PENDING",
    },
    createdBy: {
      type: String,
      required: true,
    },
    updatedBy: {
      type: String,
      required: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt automatically
  }
);

export default mongoose.model<IDispatchManifest>(
  "DispatchManifest",
  DispatchManifestSchema
);
