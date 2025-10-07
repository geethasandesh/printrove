import mongoose, { Document, Schema, Model, Types } from "mongoose";

export interface IVariantPrintOption {
  printConfigId: Types.ObjectId;
  optionValue: string;
  basePrice: number;
  ratePerSqInch: number;
  dimensions: {
    width: number;
    height: number;
    top: number;
    left: number;
  };
}

const VariantPrintOptionSchema: Schema<IVariantPrintOption> = new Schema(
  {
    printConfigId: { type: Schema.Types.ObjectId, required: true },
    optionValue: { type: String, required: true },
    basePrice: { type: Number, required: true },
    ratePerSqInch: { type: Number, required: true },
    dimensions: {
      width: { type: Number, required: true },
      height: { type: Number, required: true },
      top: { type: Number, required: true },
      left: { type: Number, required: true },
    },
  },
  { _id: false }
);

/** Embedded sub-variant for grouping under options */
export interface IEmbeddedVariant {
  sku: string;
  printOptions?: IVariantPrintOption[];
  zohoItemId?: string;
  productWeight?: number;
  shippingWeight?: number;
}

const EmbeddedVariantSchema: Schema<IEmbeddedVariant> = new Schema(
  {
    sku: { type: String, required: true, trim: true },
    printOptions: { type: [VariantPrintOptionSchema], default: [] },
    zohoItemId: { type: String },
    productWeight: { type: Number },
    shippingWeight: { type: Number },
  },
  { _id: false }
);

export interface IVariantOption {
  name: string;
  value: string;
  variants?: IEmbeddedVariant[];
}

export interface IVariant extends Document {
  productId: Types.ObjectId;
  sku: string;
  options: IVariantOption[];
  printOptions?: IVariantPrintOption[];
  zohoItemId?: string;
  productWeight?: number;
  shippingWeight?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const VariantOptionSchema: Schema<IVariantOption> = new Schema(
  {
    name: { type: String, required: true },
    value: { type: String, required: true },
    variants: { type: [EmbeddedVariantSchema], default: [] },
  },
  { _id: false }
);

const VariantSchema: Schema<IVariant> = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    sku: { type: String, required: true, unique: true, trim: true },
    options: { type: [VariantOptionSchema], default: [] },
    printOptions: { type: [VariantPrintOptionSchema], default: [] },
    zohoItemId: { type: String },
    productWeight: { type: Number },
    shippingWeight: { type: Number },
  },
  { timestamps: true }
);

// Index to support efficient grouping/aggregation by any option name and value
VariantSchema.index({ "options.name": 1, "options.value": 1 });

export const Variant: Model<IVariant> = mongoose.model<IVariant>(
  "Variant",
  VariantSchema
);
