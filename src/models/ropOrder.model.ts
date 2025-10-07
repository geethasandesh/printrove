import mongoose, { Schema, Document } from "mongoose";

export interface IVendorSplit {
  vendorId: string;
  vendorName: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface IROPOrder extends Document {
  productId: string;
  variantKey: string;
  sku: string;
  productName: string;
  variantCombination: string;
  
  // Calculation data
  currentStock: number;
  pendingQuantity: number; // From open POs
  yetToBeReceived: number; // From pending shipments
  
  averageDailyUsage: number;
  maximumDailyUsage: number;
  leadTimeDemand: number;
  safetyStock: number;
  rop: number;
  estimatedQuantity: number;
  
  // Order data
  suggestedQuantity: number;
  adjustedQuantity?: number; // Manual override
  toOrderQuantity: number; // Final quantity to order
  
  // Vendor allocation
  primaryVendor?: {
    vendorId: string;
    vendorName: string;
    rate: number;
  };
  vendorSplits: IVendorSplit[];
  
  status: "pending" | "ordered" | "cancelled" | "adjusted";
  orderCreatedAt?: Date;
  lastCalculatedAt: Date;
  
  createdAt: Date;
  updatedAt: Date;
}

const VendorSplitSchema = new Schema<IVendorSplit>({
  vendorId: { type: String, required: true },
  vendorName: { type: String, required: true },
  quantity: { type: Number, required: true },
  rate: { type: Number, required: true },
  amount: { type: Number, required: true },
});

const ROPOrderSchema = new Schema<IROPOrder>(
  {
    productId: {
      type: String,
      required: true,
      index: true,
    },
    variantKey: {
      type: String,
      required: true,
    },
    sku: {
      type: String,
      required: true,
      index: true,
    },
    productName: {
      type: String,
      required: true,
    },
    variantCombination: {
      type: String,
      required: true,
    },
    currentStock: { type: Number, required: true },
    pendingQuantity: { type: Number, default: 0 },
    yetToBeReceived: { type: Number, default: 0 },
    
    averageDailyUsage: { type: Number, required: true },
    maximumDailyUsage: { type: Number, required: true },
    leadTimeDemand: { type: Number, required: true },
    safetyStock: { type: Number, required: true },
    rop: { type: Number, required: true },
    estimatedQuantity: { type: Number, required: true },
    
    suggestedQuantity: { type: Number, required: true },
    adjustedQuantity: { type: Number },
    toOrderQuantity: { type: Number, required: true },
    
    primaryVendor: {
      vendorId: { type: String },
      vendorName: { type: String },
      rate: { type: Number },
    },
    vendorSplits: [VendorSplitSchema],
    
    status: {
      type: String,
      enum: ["pending", "ordered", "cancelled", "adjusted"],
      default: "pending",
    },
    orderCreatedAt: { type: Date },
    lastCalculatedAt: { type: Date, required: true },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
ROPOrderSchema.index({ status: 1, lastCalculatedAt: -1 });
ROPOrderSchema.index({ productId: 1, variantKey: 1 });

export default mongoose.model<IROPOrder>("ROPOrder", ROPOrderSchema);

