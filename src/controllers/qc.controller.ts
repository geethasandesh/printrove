import { Request, Response } from "express";
import { QCService } from "../services/qc.service";
import { logger } from "../winston";

export class QCController {
  private qcService: QCService;

  constructor() {
    this.qcService = new QCService();

    // Bind methods to ensure 'this' context is preserved
    this.getQCRecords = this.getQCRecords.bind(this);
    this.getQCDetails = this.getQCDetails.bind(this);
    this.updateQCStatus = this.updateQCStatus.bind(this);
  }

  /**
   * Get all planning records with QC status
   */
  async getQCRecords(req: Request, res: Response) {
    try {
      // Extract pagination and search parameters from query
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit
        ? parseInt(req.query.limit as string, 10)
        : 10;
      const search = (req.query.search as string) || "";

      const result = await this.qcService.getQCRecords(page, limit, search);
      res.json(result);
    } catch (error: any) {
      logger.error("Error getting QC records:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to get QC records",
      });
    }
  }

  /**
   * Get detailed product preview for QC
   */
  async getQCDetails(req: Request, res: Response) {
    try {
      const planId = req.params.planId;
      const result = await this.qcService.getQCDetails(planId);
      res.json(result);
    } catch (error: any) {
      logger.error("Error getting QC details:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to get QC details",
      });
    }
  }

  /**
   * Update QC status for a planning record
   */
  async updateQCStatus(req: Request, res: Response) {
    try {
      const planId = req.params.planId;
      const { status, reason } = req.body;

      if (!status || !["pass", "fail"].includes(status)) {
        res.status(400).json({
          success: false,
          error: "Status must be either 'pass' or 'fail'",
        });
      }

      const userId = "system";
      const result = await this.qcService.updateQCStatus(
        planId,
        status,
        reason,
        userId
      );
      res.json(result);
    } catch (error: any) {
      logger.error("Error updating QC status:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to update QC status",
      });
    }
  }
}

// Export a singleton instance
export default new QCController();
