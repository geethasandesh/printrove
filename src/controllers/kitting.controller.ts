import { Request, Response } from "express";
import { KittingService } from "../services/kitting.service";
import { logger } from "../winston";

export class KittingController {
  private service: KittingService;

  constructor() {
    this.service = new KittingService();

    // Bind methods to ensure 'this' context is preserved
    this.getKittingBatches = this.getKittingBatches.bind(this);
    this.getBatchPlanningRecords = this.getBatchPlanningRecords.bind(this);
    this.markBatchAsKittingCompleted =
      this.markBatchAsKittingCompleted.bind(this);
  }

  /**
   * Get all batches with planning records in QC/Kitting status
   */
  async getKittingBatches(req: Request, res: Response) {
    try {
      const result = await this.service.getKittingBatches();
      res.json(result);
    } catch (error: any) {
      logger.error("Error getting kitting batches:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to get kitting batches",
      });
    }
  }

  /**
   * Get all planning records for a specific batch
   */
  async getBatchPlanningRecords(req: Request, res: Response) {
    try {
      const batchId = req.params.batchId;
      const result = await this.service.getBatchPlanningRecords(batchId);
      res.json(result);
    } catch (error: any) {
      logger.error("Error getting batch planning records:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to get batch planning records",
      });
    }
  }

  /**
   * Mark a batch as "Kitting Completed"
   * @param req Request with batchId parameter
   * @param res Response with updated batch information
   */
  markBatchAsKittingCompleted = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const { batchId } = req.params;
      const userId = "system"; // Get user ID from authenticated request

      if (!batchId) {
        res.status(400).json({
          success: false,
          message: "Batch ID is required",
        });
        return;
      }

      const result = await this.service.markBatchAsKittingCompleted(
        batchId,
        userId
      );

      if (result.success) {
        res.status(200).json(result);
      } else {
        // If the service returns success: false but doesn't throw an error
        // (e.g., when there are still records in Kitting status)
        res.status(400).json(result);
      }
    } catch (error: any) {
      logger.error("Error marking batch as kitting completed:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to mark batch as kitting completed",
      });
    }
  };
}

// Export a singleton instance
export default new KittingController();
