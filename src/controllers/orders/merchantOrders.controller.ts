import { Request, Response } from "express";
import { MerchantOrdersService } from "../../services/orders/merchantOrders.service";

export class MerchantOrdersController {
  private merchantOrdersService = new MerchantOrdersService();

  getMerchantOrders = async (req: Request, res: Response): Promise<void> => {
    try {
      const merchantId = req.params.merchantId || req.query.merchantId;
      if (!merchantId) {
         res.status(400).json({ message: "merchantId is required" });
         return;
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;

      const result = await this.merchantOrdersService.getMerchantOrders(
        merchantId as string,
        page,
        limit
      );
      res.status(200).json(result);
    } catch (error) {
       res.status(500).json({ message: "Failed to fetch merchant orders", error });
    }
  };

  getOrderByMerchantAndOrderId = async (req: Request, res: Response): Promise<void> => {
    try {
      const merchantId = req.params.merchantId;
      const orderId = req.params.orderId;
      if (!merchantId || !orderId) {
        res.status(400).json({ message: "merchantId and orderId are required" });
        return;
      }

      const order = await this.merchantOrdersService.getOrderByMerchantAndOrderId(
        merchantId,
        orderId
      );
      if (!order) {
        res.status(404).json({ message: "Order not found" });
        return;
      }
      res.status(200).json({ data: order });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch order", error });
    }
  };
}
