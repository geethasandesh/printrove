import { Request, Response } from "express";
import { PutAwayService } from "../services/putaway.service";
import { logger } from "../winston";

export class PutAwayController {
  private service: PutAwayService;

  constructor() {
    this.service = new PutAwayService();
  }

  createPutAway = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.body.createdBy; // Or get from auth context: req.user?.id
      const input = {
        ...req.body,
        createdBy: userId,
      };

      // Validate input
      if (!input.referenceNumber) {
        res
          .status(400)
          .json({ success: false, message: "Reference number is required" });
        return;
      }

      if (!["INCOMING", "PRODUCTION"].includes(input.putawayType)) {
        res
          .status(400)
          .json({ success: false, message: "Invalid putaway type" });
        return;
      }

      if (
        !input.lineItems ||
        !Array.isArray(input.lineItems) ||
        input.lineItems.length === 0
      ) {
        res.status(400).json({
          success: false,
          message: "At least one line item is required",
        });
        return;
      }

      // Verify totalQty matches sum of line items
      const calculatedTotal = input.lineItems.reduce(
        (sum: number, item: any) => sum + item.qty,
        0
      );
      if (input.totalQty !== calculatedTotal) {
        res.status(400).json({
          success: false,
          message: `Total quantity (${input.totalQty}) does not match sum of line items (${calculatedTotal})`,
        });
        return;
      }

      const result = await this.service.createPutAwayWithStockUpdate(input);
      res.status(201).json({ success: true, data: result });
    } catch (error: any) {
      logger.error("Error creating put away:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to create put away",
      });
    }
  };

  /**
   * Get all putaway records with pagination and optional search
   */
  getPutAways = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.service.getPutAways(page, limit, search);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error("Error fetching putaway records:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch putaway records",
      });
    }
  };

  /**
   * Get a single putaway record by ID
   */
  getPutAwayById = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = req.params.id;
      const result = await this.service.getPutAwayById(id);

      if (!result) {
        res.status(404).json({
          success: false,
          message: "PutAway record not found",
        });
        return;
      }

      res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      logger.error(`Error fetching putaway with ID ${req.params.id}:`, error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch putaway record",
      });
    }
  };

  /**
   * Delete a putaway record (soft delete)
   */
  deletePutAway = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = req.params.id;
      // In a real app, get this from authentication middleware
      const userId = req.body.userId || "system";

      const result = await this.service.deletePutAway(id, userId);

      if (!result) {
        res.status(404).json({
          success: false,
          message: "PutAway record not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "PutAway record deleted successfully",
        data: result,
      });
    } catch (error: any) {
      logger.error(`Error deleting putaway with ID ${req.params.id}:`, error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete putaway record",
      });
    }
  };
}
