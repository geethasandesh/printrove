import mongoose, { Schema, Document, Types } from "mongoose";

export interface StoreCredit extends Document {
  bill_number: string;
  bill_type: string;
  payment_status: string;
  amount: number;
  merchant_id: Types.ObjectId;
  sc_billing_info_id: Types.ObjectId;
}

const StoreCreditSchema = new Schema(
  {
    bill_number: { type: String, required: true },
    bill_type: { type: String, required: true },
    payment_status: { type: String, required: true },
    amount: { type: Number, required: true },
    merchant_id: { type: Schema.Types.ObjectId, ref: "Merchant", required: true },
    sc_billing_info_id: { type: Schema.Types.ObjectId, ref: "SCBillingInfo", required: true },
  },
  { timestamps: true }
);

export default mongoose.model<StoreCredit>("StoreCredit", StoreCreditSchema);
