import { Request, Response } from "express";
import { OrderService } from "../../services/orders/orders.service";
import { logger } from "../../winston";

export class OrderController {
  private service: OrderService;

  constructor() {
    this.service = new OrderService();
  }

  getOrders = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.service.getOrders(page, limit, search);

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error: any) {
      logger.error("Error fetching orders:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch orders",
      });
    }
  };
}
