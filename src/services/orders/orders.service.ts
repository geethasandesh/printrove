import orderModel from "../../models/order.model";
import { logger } from "../../winston";

interface OrderResponse {
  _id: string;
  placedOn: string;
  type: string;
  orderId: string;
  reference: string;
  merchant: string;
  customerName: string;
  shippingMode: string;
  trackingId: string;
  status: string;
  estimatedDeliveryDate: string;
}

interface PaginatedOrdersResponse {
  data: OrderResponse[];
  total: number;
  page: number;
  limit: number;
}

export class OrderService {
  async getOrders(
    page: number,
    limit: number,
    search?: string
  ): Promise<PaginatedOrdersResponse> {
    try {
      const skip = (page - 1) * limit;
      const query: any = {};

      if (search) {
        query.$or = [
          { "rawBody.order_number": { $regex: search, $options: "i" } },
          { "rawBody.email": { $regex: search, $options: "i" } },
          { "rawBody.name": { $regex: search, $options: "i" } },
          { "rawBody.reference": { $regex: search, $options: "i" } },
        ];
      }

      const [orders, total] = await Promise.all([
        orderModel
          .find(query)
          .sort({ "rawBody.created_at": -1 })
          .skip(skip)
          .limit(limit),
        orderModel.countDocuments(query),
      ]);

      const formattedOrders: OrderResponse[] = orders.map((order) => {
        const rawBody = order.rawBody;
        const shippingAddress = rawBody.shipping_address;
        const customer = rawBody.customer;

        return {
          _id: order.id?.toString(),
          placedOn: new Date(rawBody.created_at).toLocaleDateString(),
          type: rawBody.source_name || "web",
          orderId: rawBody.order_number.toString(),
          reference: rawBody.reference || "-",
          merchant: rawBody.merchant_business_entity_id || "-",
          customerName:
            `${customer?.first_name || ""} ${
              customer?.last_name || ""
            }`.trim() || "-",
          shippingMode: rawBody.shipping_lines?.[0]?.title || "Standard",
          trackingId: rawBody.fulfillments?.[0]?.tracking_number || "-",
          status: this.getOrderStatus(
            rawBody.fulfillment_status,
            rawBody.financial_status
          ),
          estimatedDeliveryDate: this.calculateEDD(rawBody.created_at),
        };
      });

      return {
        data: formattedOrders,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching orders:", error);
      throw error;
    }
  }

  private getOrderStatus(
    fulfillmentStatus: string | null,
    financialStatus: string
  ): string {
    if (fulfillmentStatus === "delivered") return "DELIVERED";
    if (fulfillmentStatus === "fulfilled") return "SHIPPED";
    if (financialStatus === "paid") return "CONFIRMED";
    return "PENDING";
  }

  private calculateEDD(createdAt: string): string {
    const orderDate = new Date(createdAt);
    // Add 5 business days for estimated delivery
    const edd = new Date(orderDate);
    edd.setDate(orderDate.getDate() + 5);
    return edd.toLocaleDateString();
  }
}
