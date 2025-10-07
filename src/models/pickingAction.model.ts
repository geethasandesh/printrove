import mongoose, { Schema, Document } from "mongoose";

export interface IPickingAction extends Document {
  pickingId: mongoose.Types.ObjectId;
  productId: string;
  productName: string;
  variant: string;
  requiredQty: number;
  pickedQty: number;
  surplusQty: number;
  binPickedFrom: string;
  pickedBy: string;
  pickedAt: Date;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  sku?: string;
}

const PickingActionSchema = new Schema(
  {
    pickingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Picking",
      required: true,
    },
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    variant: { type: String, required: false },
    requiredQty: { type: Number, required: true, min: 0 },
    pickedQty: { type: Number, required: true, min: 0 },
    surplusQty: { type: Number, default: 0 },
    binPickedFrom: { type: String, required: true },
    pickedBy: { type: String, required: true },
    pickedAt: { type: Date, default: Date.now },
    isDeleted: { type: Boolean, default: false },
    sku: { type: String, required: false }, // Optional SKU field
  },
  { timestamps: true }
);

export default mongoose.model<IPickingAction>(
  "PickingAction",
  PickingActionSchema
);
