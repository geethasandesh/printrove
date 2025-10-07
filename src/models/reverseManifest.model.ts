import mongoose, { Document, Schema } from "mongoose";

export enum ReverseManifestStatus {
  OPEN = "OPEN",
  COMPLETED = "COMPLETED",
}

export interface IReverseManifestItem extends Document {
  orderId: string;
  products: Array<{
    productId: string;
    quantity: number;
    inventoryType: string;
    sku?: string;
    productName?: string;
  }>;
  addedAt: Date;
  addedBy: string;
  isProcessed: boolean;
}

export interface IReverseManifest extends Document {
  manifestId: string;
  pickupPerson: string;
  pickupPersonNumber: string;
  shippingCompany: string;
  createdTime: Date;
  status: ReverseManifestStatus;
  completedTime?: Date;
  receivedBy?: string;
  orders: IReverseManifestItem[];
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  orderCount: number;
  orderIds: string[];
}

const ReverseManifestItemSchema = new Schema<IReverseManifestItem>({
  orderId: { type: String, required: true },
  products: [
    {
      productId: { type: String, required: true },
      sku: { type: String, default: "Unknown SKU" },
      quantity: { type: Number, required: true },
      qty: { type: Number }, // Alias for quantity
      inventoryType: {
        type: String,
      },
      _id: { type: mongoose.Schema.Types.ObjectId, auto: true },
    },
  ],
  addedAt: { type: Date, default: Date.now },
  addedBy: { type: String, required: true },
  isProcessed: { type: Boolean, default: false },
});

const ReverseManifestSchema = new Schema<IReverseManifest>(
  {
    manifestId: {
      type: String,
      required: true,
      unique: true,
    },
    pickupPerson: { type: String, required: true },
    pickupPersonNumber: { type: String, required: true },
    shippingCompany: { type: String, required: true },
    createdTime: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: Object.values(ReverseManifestStatus),
      default: ReverseManifestStatus.OPEN,
    },
    completedTime: { type: Date },
    receivedBy: { type: String },
    orders: [ReverseManifestItemSchema],
    createdBy: { type: String, required: true, default: "system" },
    updatedBy: { type: String, required: true, default: "system" },
    isDeleted: { type: Boolean, default: false },
    orderCount: {
      type: Number,
      default: 0,
    },
    orderIds: [{ type: String }],
  },
  { timestamps: true }
);

// Virtual for getting the order count
ReverseManifestSchema.virtual("reverseCount").get(function () {
  return this.orders.length;
});

// Pre-save middleware to update orderCount and orderIds
ReverseManifestSchema.pre("save", function (next) {
  if (this.orders) {
    this.orderCount = this.orders.length;
    this.orderIds = this.orders.map((order) => order.orderId);
  }
  next();
});

const ReverseManifest = mongoose.model<IReverseManifest>(
  "ReverseManifest",
  ReverseManifestSchema
);

export default ReverseManifest;
