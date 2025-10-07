import mongoose, { Schema, Document } from "mongoose";

export interface IPrintConfig extends Document {
  name: string;
  // options are plain string values now
  options: string[];
  associatedProductIds: mongoose.Types.ObjectId[];
  status: string;
  createdAt?: Date;
  updatedAt?: Date;
}
const PrintConfigSchema: Schema = new Schema(
  {
    name: { type: String, required: true },
    options: { type: [String], default: [] },
    associatedProductIds: [
      { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    ],
    status: { type: String, default: "active", required: true },
  },
  { timestamps: true }
);

export default mongoose.model<IPrintConfig>("PrintConfig", PrintConfigSchema);
