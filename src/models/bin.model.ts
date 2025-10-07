import mongoose, { Schema, Document } from "mongoose";

export interface IBin extends Document {
  name: string;
  category: string;
  createdAt?: Date;
  updatedAt?: Date;
  createdBy: string;
  updatedBy: string;
  isDeleted: boolean;
}

const BinSchema: Schema = new Schema(
  {
    name: { type: String, required: true },
    category: { type: String, required: true },
    createdBy: { type: String, required: false },
    updatedBy: { type: String, required: false },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model<IBin>("Bin", BinSchema);
