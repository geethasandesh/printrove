import mongoose, { Schema, Document } from "mongoose";
export interface IOrder extends Document {
  topic: string;
  headers: Record<string, string>;
  rawBody: {
    id: number;
    order_number: number;
    created_at: string;
    source_name: string;
    reference: string;
    merchant_business_entity_id: string;
    fulfillment_status: string | null;
    financial_status: string;
    customer: {
      first_name: string;
      last_name: string;
    };
    shipping_lines: Array<{
      title: string;
    }>;
    fulfillments: Array<{
      tracking_number: string;
    }>;
    shipping_address: {
      name: string;
    };
  };
  receivedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema(
  {
    topic: String,
    headers: Schema.Types.Mixed,
    rawBody: Schema.Types.Mixed,
    receivedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model<IOrder>("shopifywebhookevents", OrderSchema);
