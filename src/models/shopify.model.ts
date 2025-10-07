import mongoose, { Schema, Document } from "mongoose";

// Shopify Store Document Interface
export interface IShopifyStore extends Document {
  shop: string;
  accessToken: string;
  scope: string;
  timestamp: Date;
  isActive: boolean;
  metadata?: Record<string, any>;
}

// Shopify Store Schema
const ShopifyStoreSchema: Schema = new Schema(
  {
    shop: {
      type: String,
      required: [true, "Shop domain is required"],
      unique: true,
      trim: true,
    },
    accessToken: {
      type: String,
      required: [true, "Access token is required"],
    },
    scope: {
      type: String,
      required: [true, "Scope is required"],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        // Remove sensitive data when converting to JSON
        const { accessToken, ...sanitized } = ret;
        return sanitized;
      },
    },
  }
);

// Create and export Shopify Store model
const ShopifyStore = mongoose.model<IShopifyStore>(
  "ShopifyStore",
  ShopifyStoreSchema
);
export default ShopifyStore;
