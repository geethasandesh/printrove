import { Request, Response } from "express";
import { BatchService } from "../services/batch.service";
import { logger } from "../winston";

export class BatchController {
  private batchService: BatchService;

  constructor() {
    this.batchService = new BatchService();
  }

  createBatch = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = ""; //req.user?.id; // Assuming you have user info in request
      const batch = await this.batchService.createBatchWithPlanning(req.body);
      res.status(201).json({ success: true, data: batch });
    } catch (error: any) {
      logger.error("Error creating batch:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to create batch",
      });
    }
  };

  getBatches = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.batchService.getBatches(page, limit, search);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error("Error fetching batches:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch batches",
      });
    }
  };

  getBatchById = async (req: Request, res: Response): Promise<void> => {
    try {
      const batch = await this.batchService.getBatchById(req.params.id);
      if (!batch) {
        res.status(404).json({
          success: false,
          message: "Batch not found",
        });
        return;
      }
      res.status(200).json({ success: true, data: batch });
    } catch (error: any) {
      logger.error("Error fetching batch:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch batch",
      });
    }
  };

  updateBatchStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { status } = req.body;
      const userId = ""; //req.user?.id;
      const batch = await this.batchService.updateBatchStatus(
        req.params.id,
        status,
        userId
      );
      if (!batch) {
        res.status(404).json({
          success: false,
          message: "Batch not found",
        });
        return;
      }
      res.status(200).json({ success: true, data: batch });
    } catch (error: any) {
      logger.error("Error updating batch status:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update batch status",
      });
    }
  };

  deleteBatch = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = ""; //req.user?.id;
      const batch = await this.batchService.deleteBatch(req.params.id, userId);
      if (!batch) {
        res.status(404).json({
          success: false,
          message: "Batch not found",
        });
        return;
      }
      res.status(200).json({ success: true, data: batch });
    } catch (error: any) {
      logger.error("Error deleting batch:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete batch",
      });
    }
  };

  /**
   * Mark a batch as eligible for picking and create a picking record
   */
  markBatchEligibleForPicking = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = "system"; //req.user?.id || req.body.userId || "system";

      // Call the service method that handles both operations
      const result =
        await this.batchService.markBatchEligibleForPickingAndCreatePicking(
          id,
          userId
        );

      if (!result.batch) {
        res.status(404).json({
          success: false,
          message: "Batch not found",
        });
      }

      if (result.pickingError) {
        // Batch was marked eligible but picking creation failed
        res.status(207).json({
          success: true,
          message:
            "Batch marked as eligible for picking but failed to create picking record",
          data: {
            batch: result.batch,
            pickingError: result.pickingError,
          },
        });
      }

      // Everything succeeded
      res.status(200).json({
        success: true,
        message:
          "Batch marked as eligible for picking and picking record created",
        data: {
          batch: result.batch,
          picking: result.picking,
        },
      });
    } catch (error: any) {
      logger.error("Error marking batch eligible for picking:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Error marking batch eligible for picking",
      });
    }
  };

  /**
   * Download batch barcodes as PDF
   */
  downloadBatchBarcodes = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const { id } = req.params;

      logger.info(`Request to download barcodes for batch ${id}`);

      // Generate the PDF
      const pdfBuffer = await this.batchService.generateBatchBarcodePDF(id);

      // Set response headers for PDF download
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="batch-${id}-barcodes.pdf"`
      );
      res.setHeader("Content-Length", pdfBuffer.length);

      // Send the PDF
      res.send(pdfBuffer);
    } catch (error: any) {
      logger.error(`Error downloading batch barcodes: ${error.message}`);

      // If the batch wasn't found, return 404
      if (error.message.includes("not found")) {
        res.status(404).json({
          success: false,
          message: error.message,
        });
        return;
      }

      res.status(500).json({
        success: false,
        message: error.message || "Failed to generate batch barcodes",
      });
    }
  };
}
