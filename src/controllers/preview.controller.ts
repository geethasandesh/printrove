import { NextFunction, Request, Response } from "express";
import { PreviewService } from "../services/preview.service";
import { logger } from "../winston";

export class PreviewController {
  private previewService: PreviewService;

  constructor() {
    this.previewService = new PreviewService();
  }

  /**
   * Get all planning records with "Printing" status
   * @param req Express request
   * @param res Express response
   */
  async getPrintingRecords(req: Request, res: Response) {
    try {
      const result = await this.previewService.getPrintingRecords();
      res.json(result);
    } catch (error: any) {
      logger.error("Controller error fetching printing records:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to fetch printing records",
      });
    }
  }

  /**
   * Get detailed preview information for a specific planning record
   * @param req Express request with planningId parameter
   * @param res Express response
   */
  async getPreviewDetails(req: Request, res: Response) {
    try {
      const planningId = req.params.planningId;

      if (!planningId) {
        res.status(400).json({
          success: false,
          error: "Planning ID is required",
        });
      }

      const result = await this.previewService.getPreviewDetails(planningId);
      res.json(result);
    } catch (error: any) {
      logger.error("Controller error fetching preview details:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to fetch preview details",
      });
    }
  }

  updatePreviewStatus = async (req: Request, res: Response) => {
    try {
      const planningId = req.params.planningId;
      const { status, reason } = req.body;
      const userId = "system";

      if (!userId) {
        res.status(401).json({
          success: false,
          error: "User ID is required",
        });
      }

      const result = await this.previewService.updatePreviewStatus(
        planningId,
        status,
        reason,
        userId
      );
      res.json(result);
    } catch (error: any) {
      logger.error("Error updating preview status:", error);
      res.status(400).json({
        success: false,
        error: error.message || "Failed to update preview status",
      });
    }
  };
}
