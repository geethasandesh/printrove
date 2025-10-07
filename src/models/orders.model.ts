import mongoose, { Schema, Document } from "mongoose";

// 📦 Interface for a single layer (text or image) used in printing
export interface IPrintLayer {
  type: "text" | "image";
  position: "front" | "back" | "sleeve";
  width: { px: number; inch: number };
  height: { px: number; inch: number };
  top: { px: number; inch: number };
  left: { px: number; inch: number };
  rotate: number;
  text?: string;
  fileUrl?: string;
  boundingBox?: {
    width: number;
    height: number;
    top: number;
    left: number;
  };
}

// 🧵 Individual product in the order
export interface IOrderVariant {
  id: string;
  sku?: string;
  variants?: string[];
  qty: number;
  price: number;
  size: "XS" | "S" | "M" | "L" | "XL" | "XXL";
  color: "white" | "yellow" | "blue";
  brandingImageUrl?: string;
  printLayers?: IPrintLayer[];
}

// 📬 Shipping address and payment mode
export interface IShippingAddress {
  fullName: string;
  orderNumber?: string;
  shippingMethod: "prepaid" | "cash on delivery" | "self shipping";
  storeName: string;
  phoneNumber: number;
  alterNatePhoneNumber?: number;
  address1: string;
  address2?: string;
  landmark?: string;
  country: string;
  state: string;
  city: string;
  zip: string;
  shippingCharges?: number;
  otherCharges?: number;
  totalAmount: number;
}

// 🏪 Merchant info
export interface IMerchant {
  id: string;
  name: string;
}

// 🧾 Main order document
export interface IOrder extends Document {
  orderId: string;
  products: IOrderVariant[];
  shippingAddress: IShippingAddress;
  merchant: IMerchant;
  orderStatus: string;
  batchId?: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  pragmaOrderId?: string;
  pragmaSyncStatus?: "pending" | "synced" | "failed";
  pragmaSyncedAt?: Date;
  pragmaSyncError?: string;
  pragmaData?: any;
  brandingImages?: string[];
  print_configuration: any[];
}

// 🧩 Schema
const OrderSchema = new Schema<IOrder>(
  {
    orderId: { type: String, required: true, unique: true },
    products: [
      {
        id: { type: String, required: true },
        sku: { type: String, default: "" },
        variants: [{ type: String }],
        qty: { type: Number, required: true },
        price: { type: Number, required: true },
        size: {
          type: String,
          enum: ["XS", "S", "M", "L", "XL", "XXL"],
          required: true,
        },
        color: {
          type: String,
          enum: ["white", "yellow", "blue"],
          required: true,
        },
        printLayers: [
          {
            type: {
              type: String,
              enum: ["text", "image"],
              required: true,
            },
            position: {
              type: String,
              enum: ["front", "back", "sleeve"],
              required: true,
            },
            width: {
              px: { type: Number, required: true },
              inch: { type: Number, required: true },
            },
            height: {
              px: { type: Number, required: true },
              inch: { type: Number, required: true },
            },
            top: {
              px: { type: Number, required: true },
              inch: { type: Number, required: true },
            },
            left: {
              px: { type: Number, required: true },
              inch: { type: Number, required: true },
            },
            rotate: { type: Number, required: true },
            text: { type: String },
            fileUrl: { type: String },
            mockupUrl: { type: String },
            boundingBox: {
              width: { type: Number },
              height: { type: Number },
              top: { type: Number },
              left: { type: Number },
            },
          },
        ],
      },
    ],
    shippingAddress: {
      fullName: { type: String, required: true },
      storeName: { type: String, required: true },
      address1: { type: String, required: true },
      phoneNumber: { type: Number, required: true },
      alterNatePhoneNumber: { type: Number },
      orderNumber: { type: String },
      shippingMethod: {
        type: String,
        enum: ["prepaid", "cash on delivery", "self shipping"],
        required: true,
      },
      address2: String,
      landmark: String,
      country: { type: String, required: true },
      state: { type: String, required: true },
      city: { type: String, required: true },
      zip: { type: String, required: true },
      shippingCharges: { type: Number, default: 0 },
      otherCharges: { type: Number, default: 0 },
      totalAmount: { type: Number, required: true },
    },
    merchant: {
      id: { type: String, required: true },
      name: { type: String, required: true },
    },
    orderStatus: {
      type: String,
      enum: ["Created", "In Production", "Fullfilled", "delivered"],
      default: "Created",
    },
    isDeleted: { type: Boolean, default: false },
    pragmaOrderId: { type: String, default: null },
    pragmaSyncStatus: {
      type: String,
      enum: ["pending", "synced", "failed"],
      default: "pending",
    },
    pragmaSyncedAt: { type: Date, default: null },
    pragmaSyncError: { type: String, default: null },
    pragmaData: { type: mongoose.Schema.Types.Mixed, default: null },
    brandingImages: [{ type: String }],
    print_configuration: [
      {
        type: {
          type: String,
          enum: ["dtf", "dtg", "sublimation"],
          required: true,
          lowercase: true,
          trim: true,
        },
        position: {
          type: String,
          enum: ["front", "back", "sleeve"],
          required: true,
          lowercase: true,
          trim: true,
        },
        width: {
          px: { type: Number, required: true },
          inch: { type: Number, required: true },
        },
        height: {
          px: { type: Number, required: true },
          inch: { type: Number, required: true },
        },
        top: {
          px: { type: Number, required: true },
          inch: { type: Number, required: true },
        },
        left: {
          px: { type: Number, required: true },
          inch: { type: Number, required: true },
        },
        mockup_url: { type: String },
        design_file: { type: String },
      },
    ],
  },
  { timestamps: true }
);

// Index for faster analytics by SKU and createdAt
OrderSchema.index({ "products.sku": 1, createdAt: 1 });

export default mongoose.model<IOrder>("Order", OrderSchema);
