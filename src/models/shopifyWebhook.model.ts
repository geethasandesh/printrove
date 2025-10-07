import mongoose, { Schema, Document } from "mongoose";
import { ShopifyWebhookEvent } from "../interfaces/shopify-webhook.interface";

export interface IShopifyWebhookEvent extends ShopifyWebhookEvent, Document {}

const ShopifyWebhookEventSchema = new Schema(
  {
    topic: { type: String, required: true },
    headers: { type: Map, of: String },
    rawBody: { type: Schema.Types.Mixed },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model<IShopifyWebhookEvent>(
  "ShopifyWebhookEvent",
  ShopifyWebhookEventSchema
);
