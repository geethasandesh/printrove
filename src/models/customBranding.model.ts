import mongoose, { Schema, Document } from "mongoose";

export interface IProductAssignment {
  sku: string;
  name: string;
  last_updated: Date;
}

export interface IBrandingTemplateEntry {
  _id?: string;
  type: string;
  media_url?: string;
  color?: string;
  quantity?: number;
  white_qty?: number;
  black_qty?: number;
  associated_products?: IProductAssignment[];
  status?: string;
}

export interface IBrandingTemplate extends Document {
  name: string;
  email: string;
  total_order_value: number;
  templates: IBrandingTemplateEntry[];
}

const ProductAssignmentSchema: Schema = new Schema({
  sku: String,
  name: String,
  last_updated: Date,
});

const BrandingTemplateEntrySchema: Schema = new Schema({
  type: { type: String, required: true },
  media_url: String,
  color: String,
  quantity: Number,
  white_qty: Number,
  black_qty: Number,
  status: { type: String, default: "Pending" },
  associated_products: {
    type: [ProductAssignmentSchema],
    default: undefined,
  },
});

const BrandingTemplateSchema: Schema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    total_order_value: Number,
    templates: [BrandingTemplateEntrySchema], // key change
  },
  { timestamps: true }
);

export default mongoose.model<IBrandingTemplate>(
  "BrandingTemplate",
  BrandingTemplateSchema
);