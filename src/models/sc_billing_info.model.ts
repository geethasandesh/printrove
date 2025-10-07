import mongoose, { Schema, Document, Types } from "mongoose";

export interface ISCBillingInfo extends Document {
  full_name: string;
  phone_number: string;
  address_line_1: string;
  country: string;
  landmark?: string;
  state: string;
  pincode: string;
  city: string;
  merchant_id: Types.ObjectId;
}

const SCBillingInfoSchema = new Schema(
  {
    full_name: { type: String, required: true },
    phone_number: { type: String, required: true },
    address_line_1: { type: String, required: true },
    country: { type: String, required: true },
    landmark: { type: String },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    city: { type: String, required: true },
    merchant_id: { type: Schema.Types.ObjectId, ref: "Merchant", required: true },
    card_name: { type: String, required: true },
    card_number: { type: String, required: true },
    expiry_date: { type: String, required: true },
    cvv: { type: String, required: true },
},
  { timestamps: true }
);

export default mongoose.model<ISCBillingInfo>("SCBillingInfo", SCBillingInfoSchema);
