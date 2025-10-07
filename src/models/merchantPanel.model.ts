import mongoose, { Schema, Document, Types } from "mongoose";

// ===============================
// Subdocument Interfaces
// ===============================
export interface IUser {
  _id?: Types.ObjectId;
  name: string;
  email_id: string;
  phone_number: string;
  password: string;
  created_date: Date;
}

export interface IShippingMethod {
  method_name: string;
  product: string;
}

// ===============================
// Main Merchant Interface
// ===============================
export interface IMerchant extends Document {
  profile: {
    full_name: string;
    last_name: string;
    phone_number: string;
    email: string;
    password: string;
    store_name: string;
  };
  business_and_banking_info: {
    company_name: string;
    store_name: string;
    country: string;
    state: string;
    city: string;
    pincode: string;
    address_line1: string;
    address_line2: string;
    gstin: string;
    bank_holder_name: string;
    account_number: string;
    ifsc_code: string;
  };
  user_list: IUser[];
  courier: {
    courier_priority: "Auto" | "Manual";
    shipping_methods: IShippingMethod[];
  };
  notification: {
    order_created_email: boolean;
    credit_transactions_email: boolean;
    order_returned_email: boolean;
    credits_below_threshold: number;
    order_tracking: "Email" | "SMS";
  };
  balance_amount: number;
}

// ===============================
// Schemas
// ===============================
const UserSchema = new Schema<IUser>({
  name: { type: String, required: true },
  email_id: { type: String, required: true },
  phone_number: { type: String, required: true },
  password: { type: String, required: true },
  created_date: { type: Date, default: Date.now },
});

const ShippingMethodSchema = new Schema<IShippingMethod>({
  method_name: { type: String, required: true },
  product: { type: String, required: true },
});

// ===============================
// Merchant Schema
// ===============================
const MerchantSchema = new Schema<IMerchant>(
  {
    profile: {
      full_name: { type: String },
      last_name: { type: String },
      phone_number: { type: String },
      email: { type: String },
      password: { type: String },
      store_name: { type: String },
    },
    business_and_banking_info: {
      company_name: { type: String },
      store_name: { type: String },
      country: { type: String },
      state: { type: String },
      city: { type: String },
      pincode: { type: String },
      address_line1: { type: String },
      address_line2: { type: String },
      gstin: { type: String },
      bank_holder_name: { type: String },
      account_number: { type: String },
      ifsc_code: { type: String },
    },
    user_list: [UserSchema],
    courier: {
      courier_priority: {
        type: String,
        enum: ["Auto", "Manual"],
        required: true,
      },
      shipping_methods: [ShippingMethodSchema],
    },
    notification: {
      order_created_email: { type: Boolean },
      credit_transactions_email: { type: Boolean },
      order_returned_email: { type: Boolean },
      credits_below_threshold: { type: Number },
      order_tracking: {
        type: String,
        enum: ["Email", "SMS"],
      },
    },
    balance_amount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// ===============================
// Export
// ===============================
export default mongoose.model<IMerchant>("Merchant", MerchantSchema);
