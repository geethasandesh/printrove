import mongoose, { Schema, Document } from "mongoose";

export interface IVendorCredit extends Document {
  [key: string]: any; // Allow any fields from Zoho Books
}

const VendorCreditSchema = new Schema(
  {
    vendor_credit_id: { type: String, required: true, unique: true },
    vendor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Vendor", // Reference to your Vendor model
    },
  },
  {
    timestamps: true,
    strict: false, // Allow any fields to be saved
  }
);

export default mongoose.model<IVendorCredit>(
  "VendorCredit",
  VendorCreditSchema
);
