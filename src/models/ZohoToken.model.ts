// src/models/ZohoToken.model.ts
import mongoose, { Document, Schema } from "mongoose";

export interface IZohoToken extends Document {
  brandId: string; // unique to your merchant/tenant
  access_token: string;
  refresh_token: string;
  expires_in: number;
  api_domain: string;
  token_type: string;
  fetched_at: Date;
}

const ZohoTokenSchema: Schema = new Schema({
  brandId: { type: String, required: true, unique: true }, // Ensure one token per brand
  access_token: String,
  refresh_token: String,
  expires_in: Number,
  api_domain: String,
  token_type: String,
  fetched_at: { type: Date, default: Date.now },
});

export default mongoose.model<IZohoToken>("ZohoToken", ZohoTokenSchema);
