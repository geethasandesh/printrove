import mongoose, { Document, Schema } from "mongoose";

export type PrintArea = "front" | "back" | "sleeve";

export interface IProductGrid extends Document {
  productType: string;
  front_gridline: string;
  back_gridline: string;
  sleeve_gridline: string;
  width: number;
  height: number;
  top: number;
  left: number;
  gridX: number;
  gridY: number;
  print_configurations: PrintArea[];
  key: string;
}

const ProductGridSchema = new Schema<IProductGrid>(
  {
    productType: { type: String, required: true, unique: true },
    front_gridline: { type: String, required: true },
    back_gridline: { type: String, required: true },
    sleeve_gridline: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    top: { type: Number, required: true },
    left: { type: Number, required: true },
    gridX: { type: Number, required: true },
    gridY: { type: Number, required: true },
    print_configurations: {
      type: [String],
      enum: ["front", "back", "sleeve"],
      required: true,
    },
    key: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.model<IProductGrid>("ProductGrid", ProductGridSchema);
