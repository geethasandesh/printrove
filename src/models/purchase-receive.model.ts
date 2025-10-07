import mongoose, { Document, Schema } from "mongoose";

export interface IPurchaseReceive extends Document {
  purchase_receive_id: string;
  vendor_id: Schema.Types.ObjectId;
  date: Date;
  bill_number: string;
  packages_count: number;
  shipping_company: string;
  tracking_number: string;
  status: "pending" | "completed";
  po_id?: Schema.Types.ObjectId;
  bill_id?: Schema.Types.ObjectId; // Added bill reference
  po_mapping_status: "mapped" | "no_po_available";
  vendor_credit_flag: boolean;
  vendor_credit_status?: "pending" | "completed" | "failed";
  line_items: Array<{
    product_id: Schema.Types.ObjectId;
    received_qty: number;
    rejected_qty: number;
    surplus_qty: number;
    deficit_qty: number;
    status: "perfect" | "surplus" | "deficit";
    product_name?: string; // Added optional product name
  }>;
  created_at: Date;
  updated_at: Date;
}

const purchaseReceiveSchema = new Schema<IPurchaseReceive>(
  {
    purchase_receive_id: {
      type: String,
      required: true,
      unique: true,
    },
    vendor_id: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    bill_number: {
      type: String,
      required: false,
    },
    packages_count: {
      type: Number,
      required: true,
    },
    shipping_company: {
      type: String,
      required: true,
    },
    tracking_number: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "completed"],
      default: "pending",
    },
    po_id: {
      type: Schema.Types.ObjectId,
      ref: "PurchaseOrder",
    },
    bill_id: {
      type: Schema.Types.ObjectId,
      ref: "Bill",
      required: false, // Optional reference to Bill
    },
    po_mapping_status: {
      type: String,
      enum: ["mapped", "no_po_available"],
      required: true,
    },
    vendor_credit_flag: {
      type: Boolean,
      default: false,
    },
    vendor_credit_status: {
      type: String,
      enum: ["pending", "completed", "failed"],
    },
    line_items: [
      {
        product_id: {
          type: Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
        product_name: {
          type: String,
        },
        received_qty: {
          type: Number,
          required: true,
        },
        rejected_qty: {
          type: Number,
          required: true,
          default: 0,
        },
        surplus_qty: {
          type: Number,
          default: 0,
        },
        deficit_qty: {
          type: Number,
          default: 0,
        },
        status: {
          type: String,
          enum: ["perfect", "surplus", "deficit"],
          required: true,
        },
      },
    ],
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  }
);

export const PurchaseReceive = mongoose.model<IPurchaseReceive>(
  "PurchaseReceive",
  purchaseReceiveSchema
);
