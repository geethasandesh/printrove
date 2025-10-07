import { Request, Response } from "express";
import { PrintingService } from "../services/printing.service";
import { logger } from "../winston";

export class PrintingController {
  private printingService: PrintingService;

  constructor() {
    this.printingService = new PrintingService();

    // Bind methods to ensure 'this' context is preserved
    this.getPrintingRecords = this.getPrintingRecords.bind(this);
    this.completePrinting = this.completePrinting.bind(this);
  }

  /**
   * Get all planning records with Printing status
   */
  async getPrintingRecords(req: Request, res: Response) {
    try {
      // Extract pagination and search parameters from query
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit
        ? parseInt(req.query.limit as string, 10)
        : 10;
      const search = (req.query.search as string) || "";

      const result = await this.printingService.getPrintingRecords(
        page,
        limit,
        search
      );
      res.json(result);
    } catch (error: any) {
      logger.error("Error getting printing records:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to get printing records",
      });
    }
  }

  /**
   * Mark a planning record as completed (move to QC)
   */
  async completePrinting(req: Request, res: Response) {
    try {
      const planId = req.params.planId;
      const userId = "system";

      const result = await this.printingService.completePrinting(
        planId,
        userId
      );
      res.json(result);
    } catch (error: any) {
      logger.error("Error completing printing:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to complete printing",
      });
    }
  }
}

// Export a singleton instance of the controller
export default new PrintingController();
