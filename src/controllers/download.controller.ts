import { Request, Response } from "express";
import { downloadService } from "../services/download.service";
import { logger } from "../winston";

export class DownloadController {
  /**
   * Download branding images for orders
   * @param req Request with orderIds array in the body
   * @param res Response with zip file
   */
  async downloadBrandingImages(req: Request, res: Response) {
    try {
      const { orderIds } = req.body;

      if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid array of order IDs",
        });
      }

      logger.info(
        `Request to download branding images for orders: ${orderIds.join(", ")}`
      );

      // Generate the zip file
      const zipBuffer = await downloadService.downloadBrandingImages(orderIds);

      // Set response headers for file download
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="branding-images-${new Date()
          .toISOString()
          .substring(0, 10)}.zip"`
      );
      res.setHeader("Content-Length", zipBuffer.length);

      // Send the zip file
      res.send(zipBuffer);
    } catch (error: any) {
      logger.error("Error downloading branding images:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to download branding images",
      });
    }
  }
}

export const downloadController = new DownloadController();
