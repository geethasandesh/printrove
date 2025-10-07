import { Request, Response } from "express";
import { PackingService } from "../services/packing.service";
import { logger } from "../winston";

export class PackingController {
  private service: PackingService;

  constructor() {
    this.service = new PackingService();
  }

  /**
   * Get all batches that are ready for packing
   * @param req Request
   * @param res Response with batches
   */
  getPackingBatches = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await this.service.getPackingBatches();
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error fetching packing batches:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch packing batches",
      });
    }
  };

  /**
   * Get all orders from a batch that's ready for packing
   * @param req Request with batchId parameter
   * @param res Response with orders
   */
  getBatchOrders = async (req: Request, res: Response): Promise<void> => {
    try {
      const { batchId } = req.params;

      if (!batchId) {
        res.status(400).json({
          success: false,
          message: "Batch ID is required",
        });
        return;
      }

      const result = await this.service.getBatchOrders(batchId);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error fetching batch orders:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch batch orders",
      });
    }
  };

  /**
   * Mark an order as packed
   * @param req Request with orderId and batchId parameters
   * @param res Response with success message
   */
  markOrderAsPacked = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId, batchId } = req.params;
      const userId = "system";

      if (!orderId || !batchId) {
        res.status(400).json({
          success: false,
          message: "Order ID and Batch ID are required",
        });
        return;
      }

      const result = await this.service.markOrderAsPacked(
        orderId,
        batchId,
        userId
      );
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error marking order as packed:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to mark order as packed",
      });
    }
  };

  /**
   * Get order packing details
   * @param req Request with orderId and batchId parameters
   * @param res Response with order details
   */
  getOrderPackingDetails = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const { orderId, batchId } = req.params;

      if (!orderId || !batchId) {
        res.status(400).json({
          success: false,
          message: "Order ID and Batch ID are required",
        });
        return;
      }

      const result = await this.service.getOrderPackingDetails(
        orderId,
        batchId
      );
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error fetching order packing details:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch order packing details",
      });
    }
  };
}
