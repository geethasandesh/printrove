import mongoose, { Schema, Document } from "mongoose";

export interface IProductItem extends Document {
  [key: string]: any; // Allow any fields from Zoho Books
}

const ProductItemSchema = new Schema(
  {
    item_id: { type: String, required: true, unique: true },
  },
  {
    timestamps: true,
    strict: false, // Allow any fields to be saved
  }
);

export default mongoose.model<IProductItem>(
  "ProductItem",
  ProductItemSchema,
  "productitems"
);
