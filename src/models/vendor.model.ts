import mongoose, { Schema, Document } from "mongoose";

export interface IVendor extends Document {
  [key: string]: any; // Allow any fields from Zoho
}

const VendorSchema = new Schema(
  {
    contact_id: { type: String, required: true, unique: true },
  },
  {
    timestamps: true,
    strict: false, // Allow any fields to be saved
  }
);

export default mongoose.model<IVendor>("Vendor", VendorSchema);
