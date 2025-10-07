import mongoose, { Document, Schema } from "mongoose";

export interface IPutbackLog extends Document {
  pickingId: mongoose.Types.ObjectId;
  batchId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  binId: mongoose.Types.ObjectId;
  quantity: number;
  timestamp: Date;
  performedBy: string;
  surplusId: mongoose.Types.ObjectId;
}

const putbackLogSchema = new Schema<IPutbackLog>(
  {
    pickingId: { type: Schema.Types.ObjectId, ref: "Picking", required: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    binId: { type: Schema.Types.ObjectId, ref: "Bin", required: true },
    quantity: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    performedBy: { type: String, required: true },
    surplusId: { type: Schema.Types.ObjectId, ref: "Surplus", required: true },
  },
  { timestamps: true }
);

export default mongoose.model<IPutbackLog>("PutbackLog", putbackLogSchema);
