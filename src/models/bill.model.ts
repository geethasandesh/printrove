import mongoose, { Schema, Document } from "mongoose";

export interface IBill extends Document {
  [key: string]: any; // Allow any fields from Zoho
}

const BillSchema = new Schema(
  {
    bill_id: { type: String, required: true, unique: true },
  },
  {
    timestamps: true,
    strict: false, // Allow any fields to be saved
  }
);

export default mongoose.model<IBill>("Bill", BillSchema);
