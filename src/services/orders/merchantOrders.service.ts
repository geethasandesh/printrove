import orderModel from "../../models/orders.model";
import { logger } from "../../winston";

export class MerchantOrdersService {
  async getMerchantOrders(
    merchantId: string,
    page: number = 1,
    limit: number = 10
  ) {
    try {
      const skip = (page - 1) * limit;
      const query = { "merchant.id": merchantId, isDeleted: false };

      const [orders, total] = await Promise.all([
        orderModel
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        orderModel.countDocuments(query),
      ]);

      return {
        data: orders,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching merchant orders:", error);
      throw error;
    }
  }

  async getOrderByMerchantAndOrderId(merchantId: string, orderId: string) {
    try {
      const order = await orderModel.findOne({
        "merchant.id": merchantId,
        orderId: orderId,
        isDeleted: false,
      });
      return order;
    } catch (error) {
      logger.error("Error fetching order by merchant and orderId:", error);
      throw error;
    }
  }
}
