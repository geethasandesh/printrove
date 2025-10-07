import mongoose, { Document, Schema } from "mongoose";

export interface IPutAwayLineItem {
  productId: string;
  qty: number;
  binNumber: string;  // Will store MongoDB ID of bin
  binName: string;    // Will store display name of bin
}

export interface IPutAway extends Document {
  putAwayId: string;
  referenceNumber: string;
  putawayType: "INCOMING" | "PRODUCTION";
  totalQty: number;
  lineItems: IPutAwayLineItem[];
  createdBy: string;
  createdAt: Date;
  isDeleted: boolean;
}

const PutAwaySchema = new Schema<IPutAway>({
  putAwayId: {
    type: String,
    required: true,
    unique: true,
  },
  referenceNumber: {
    type: String,
    required: true,
  },
  putawayType: {
    type: String,
    enum: ["INCOMING", "PRODUCTION"],
    required: true,
  },
  totalQty: {
    type: Number,
    required: true,
    min: 1,
  },
  lineItems: [
    {
      productId: {
        type: String,
        required: true,
      },
      qty: {
        type: Number,
        required: true,
        min: 1,
      },
      binNumber: {
        type: String,
        required: true,
        ref: 'Bin'  // Reference to Bin model
      },
      binName: {
        type: String,
        required: true,
      }
    },
  ],
  createdBy: {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
});

export default mongoose.model<IPutAway>("PutAway", PutAwaySchema);
