import { Request, Response } from "express";
import { PutbackService } from "../services/putback.service";
import { logger } from "../winston";

export class PutbackController {
  private putbackService: PutbackService;

  constructor() {
    this.putbackService = new PutbackService();
  }

  /**
   * Get list of batches with pending putbacks
   */
  getPendingPutbackBatches = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const result = await this.putbackService.getPendingPutbackBatches();
      res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      logger.error("Error fetching pending putback batches:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch pending putback batches",
      });
    }
  };

  /**
   * Get putback details for a specific picking ID
   */
  getPutbackDetailsByPickingId = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const { pickingId } = req.params;
      const result = await this.putbackService.getPutbackDetailsByPickingId(
        pickingId
      );

      if (!result.items || result.items.length === 0) {
        res.status(404).json({
          success: false,
          message: "No pending putbacks found for this picking ID",
        });
        return;
      }

      res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      logger.error(
        `Error fetching putback details for picking ${req.params.pickingId}:`,
        error
      );
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch putback details",
      });
    }
  };

  /**
   * Perform putback operation for items in a picking
   */
  performPutback = async (req: Request, res: Response): Promise<void> => {
    try {
      const { pickingId } = req.params;
      const { items } = req.body;
      const userId = req.body.userId || "system"; // In a real app, get from auth

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({
          success: false,
          message: "Request must include an array of items to putback",
        });
        return;
      }

      const result = await this.putbackService.performPutback(
        pickingId,
        items,
        userId
      );
      res.status(200).json({
        success: true,
        message: "Putback operation completed successfully",
        data: result,
      });
    } catch (error: any) {
      logger.error(
        `Error performing putback for picking ${req.params.pickingId}:`,
        error
      );
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Failed to perform putback operation",
      });
    }
  };
}
