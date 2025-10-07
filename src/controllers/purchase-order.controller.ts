import { Request, Response } from "express";
import { PurchaseOrderService } from "../services/purchase-order.service";
import { asyncHandler } from "../middleware/async.handler";
import { logger } from "../winston";

export class PurchaseOrderController {
  private purchaseOrderService: PurchaseOrderService;

  constructor() {
    this.purchaseOrderService = new PurchaseOrderService();
  }

  handleWebhook = asyncHandler(async (req: Request, res: Response) => {
    const purchaseOrder = await this.purchaseOrderService.handleWebhook(
      req.body
    );
    res.status(200).json({
      success: true,
      data: purchaseOrder,
    });
  });

  getAllPurchaseOrders = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;

    const result =
      await this.purchaseOrderService.getPurchaseOrdersWithPagination(
        page,
        limit,
        search
      );

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  getAllPurchaseOrdersWithoutPagination = asyncHandler(
    async (req: Request, res: Response) => {
      const purchaseOrders =
        await this.purchaseOrderService.getAllPurchaseOrdersWithoutPagination();

      res.status(200).json({
        success: true,
        data: purchaseOrders,
      });
    }
  );

  createPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
    const purchaseOrder = await this.purchaseOrderService.createPurchaseOrder(
      req.body
    );
    res.status(201).json({
      success: true,
      data: purchaseOrder,
    });
  });

  getPurchaseOrderById = asyncHandler(async (req: Request, res: Response) => {
    const purchaseOrder = await this.purchaseOrderService.getPurchaseOrderById(
      req.params.id
    );

    res.status(200).json({
      success: true,
      data: purchaseOrder,
    });
  });

  markPurchaseOrderAsOpen = asyncHandler(
    async (req: Request, res: Response) => {
      const { id } = req.params;

      if (!id) {
        res.status(400).json({
          success: false,
          message: "Purchase order ID is required",
        });
      }

      const updatedPO = await this.purchaseOrderService.markPurchaseOrderAsOpen(
        id
      );

      res.status(200).json({
        success: true,
        data: updatedPO,
      });
    }
  );

  downloadPurchaseOrdersPDF = asyncHandler(
    async (req: Request, res: Response) => {
      // Extract PO IDs from request body
      const { poIds } = req.body;

      if (!poIds || !Array.isArray(poIds) || poIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Please provide at least one purchase order ID",
        });
      }

      // If only one PO, download directly
      if (poIds.length === 1) {
        try {
          const pdfBuffer =
            await this.purchaseOrderService.downloadPurchaseOrderPDF(poIds[0]);

          // Get PO details for the filename
          const poDetails =
            await this.purchaseOrderService.getPurchaseOrderById(poIds[0]);
          const filename = `PO_${
            poDetails.purchaseorder_number || poIds[0]
          }.pdf`;

          // Set response headers for PDF download
          res.setHeader("Content-Type", "application/pdf");
          res.setHeader(
            "Content-Disposition",
            `attachment; filename="${filename}"`
          );

          // Send the PDF buffer
          return res.send(pdfBuffer);
        } catch (error) {
          let errorMessage = "Unknown error";
          if (error instanceof Error) {
            errorMessage = error.message;
          }
          return res.status(500).json({
            success: false,
            message: `Failed to download PDF: ${errorMessage}`,
          });
        }
      }

      // For multiple POs, create a zip file
      try {
        // Import required libraries
        const archiver = require("archiver");
        const { Readable } = require("stream");

        // Create a zip archive
        const archive = archiver("zip", {
          zlib: { level: 9 }, // Maximum compression
        });

        // Set headers for ZIP file
        res.setHeader("Content-Type", "application/zip");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="purchase_orders.zip"`
        );

        // Pipe archive data to response
        archive.pipe(res);

        // Process each PO ID and add to ZIP
        for (const poId of poIds) {
          try {
            const pdfBuffer =
              await this.purchaseOrderService.downloadPurchaseOrderPDF(poId);

            // Get PO details for filename
            const poDetails =
              await this.purchaseOrderService.getPurchaseOrderById(poId);
            const filename = `PO_${poDetails.purchaseorder_number || poId}.pdf`;

            // Add the buffer to the archive
            const pdfStream = new Readable();
            pdfStream.push(pdfBuffer);
            pdfStream.push(null);

            archive.append(pdfStream, { name: filename });
          } catch (error) {
            logger.error(
              `Error processing PO ${poId} for PDF download:`,
              error
            );
            // Continue with other POs even if one fails
          }
        }

        // Finalize the archive and send response
        await archive.finalize();
      } catch (error) {
        let errorMessage = "Unknown error";
        if (error instanceof Error) {
          errorMessage = error.message;
        }
        res.status(500).json({
          success: false,
          message: `Failed to create ZIP file: ${errorMessage}`,
        });
      }
    }
  );
}
