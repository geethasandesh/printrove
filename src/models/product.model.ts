import mongoose, { Schema, Document } from "mongoose";
import { IVariant } from "./variant.model";

const BoundingBoxSchema = new Schema({
  width_pixel: Number,
  width_inch: Number,
  height_pixel: Number,
  height_inch: Number,
  top: Number,
  left: Number,
});

const PrintLocationSchema = new Schema({
  location: String,
  productType: String,
  front_gridline: String,
  back_gridline: String,
  sleeve_gridline: String,
  basePrice: String,
  fontRate: String,
  boundingBox: BoundingBoxSchema,
  gridlines: [
    {
      key: String,
      url: String,
    },
  ],
});

const PrintConfigurationSchema = new Schema({
  name: String,
  productType: String,
  front_gridline: String,
  back_gridline: String,
  sleeve_gridline: String,
  width: Number,
  height: Number,
  top: Number,
  left: Number,
  gridX: Number,
  gridY: Number,
  // print_configurations: [String],
  locations: [PrintLocationSchema],
});

const InventoryLocationSchema = new Schema({
  name: String,
  unavailable: Number,
  committed: Number,
  available: Number,
  onHand: Number,
});

const InventorySchema = new Schema({
  sku: { type: String, required: true },
  zohoItemId: String,
  location: InventoryLocationSchema,
});

const ShippingSchema = new Schema({
  productWeight: String,
  shippingWeight: String,
});

const PricingSchema = new Schema({
  price: { type: String, default: "0" },
  compareAtPrice: { type: String, default: "0" },
  costPerItem: { type: String, default: "0" },
});

const VariantConfigurationValueSchema = new Schema({
  name: String,
  value: String,
});

const ThumbnailSchema = new Schema({
  key: String,
  url: String,
});

const VariantConfigurationSchema = new Schema({
  variantNumber: { type: String, required: true },
  combination: String,
  values: [VariantConfigurationValueSchema],
  pricing: PricingSchema,
  printConfigurations: [PrintConfigurationSchema],
  inventory: InventorySchema,
  shipping: ShippingSchema,
  thumbnails: [ThumbnailSchema],
  isZohoSynced: { type: Boolean, default: false },
  zohoItemId: String,
  zohoSyncedAt: Date,
});

const ProductSchema = new Schema(
  {
    productNumber: { type: String, required: true, unique: true },
    title: String,
    description: String,
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    thumbnails: [ThumbnailSchema],
    mockImages: [ThumbnailSchema],
    collections: [String],
    printTypes: [
      {
        type: Schema.Types.ObjectId,
        ref: "PrintConfig",
      },
    ],
    variants: [
      {
        _id: { type: String, required: true },
        name: { type: String, required: true },
        values: [String],
      },
    ],
    avgLeadTime: String,
    avgDailyUsage: String,
    // Replenishment planning fields
    avgLeadTimeDays: { type: Number, default: 0 },
    maxLeadTimeDays: { type: Number, default: 0 },
    avgDailyUsageNumber: { type: Number, default: null },
    additionalInfo: String,
    productionType: {
      type: String,
      enum: ["In-house-non-tshirt", "outsourced"],
      default: "outsourced",
    },
    variantConfigurations: {
      type: Map,
      of: VariantConfigurationSchema,
      default: {},
    },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Pre-save hook to clean variant configurations
ProductSchema.pre("save", function (this: IProductDocument) {
  if (this.variantConfigurations && this.variantConfigurations instanceof Map) {
    // Convert to plain object
    const cleanConfigs = new Map();

    for (const [key, value] of this.variantConfigurations.entries()) {
      // Skip Mongoose internal properties
      if (
        !key.startsWith("$") &&
        !key.startsWith("_") &&
        key !== "isNew" &&
        key !== "__v"
      ) {
        // Also clean the value object if it has internal properties
        if (value && typeof value === "object") {
          const cleanValue = JSON.parse(JSON.stringify(value));
          // Remove any Mongoose internal properties from the value
          Object.keys(cleanValue).forEach((valueKey) => {
            if (
              valueKey.startsWith("$") ||
              valueKey.startsWith("_") ||
              valueKey === "isNew" ||
              valueKey === "__v"
            ) {
              delete cleanValue[valueKey];
            }
          });
          cleanConfigs.set(key, cleanValue);
        } else {
          cleanConfigs.set(key, value);
        }
      }
    }

    this.variantConfigurations = cleanConfigs;
  }
});

// Static method to clean variant configurations
ProductSchema.statics.cleanVariantConfigurations = function (
  variantConfigs: any
) {
  if (!variantConfigs) return {};

  const cleanConfigs: any = {};
  const configsObj =
    variantConfigs instanceof Map
      ? Object.fromEntries(variantConfigs.entries())
      : variantConfigs;

  Object.entries(configsObj).forEach(([key, value]) => {
    // Skip Mongoose internal properties
    if (
      !key.startsWith("$") &&
      !key.startsWith("_") &&
      key !== "isNew" &&
      key !== "__v"
    ) {
      // Clean the value object as well
      if (value && typeof value === "object") {
        const cleanValue = JSON.parse(JSON.stringify(value));
        Object.keys(cleanValue).forEach((valueKey) => {
          if (
            valueKey.startsWith("$") ||
            valueKey.startsWith("_") ||
            valueKey === "isNew" ||
            valueKey === "__v"
          ) {
            delete cleanValue[valueKey];
          }
        });
        cleanConfigs[key] = cleanValue;
      } else {
        cleanConfigs[key] = value;
      }
    }
  });

  return cleanConfigs;
};

export interface IProductDocument extends Document {
  _id: string;
  title: string;
  description: string;
  status: string;
  productNumber: string;
  thumbnails: Array<{ key: string; url: string }>;
  mockImages: Array<{ key: string; url: string }>;
  collections: string[];
  printTypes: string[];
  variants: IVariant[];
  avgLeadTime: string;
  avgDailyUsage: string;
  avgLeadTimeDays?: number;
  maxLeadTimeDays?: number;
  avgDailyUsageNumber?: number | null;
  additionalInfo: string;
  productionType: string;
  variantConfigurations: Map<string, any>;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export default mongoose.model<IProductDocument>("Product", ProductSchema);
