import mongoose from "mongoose";
import Batch from "../models/batch.model";
import { IPlanning } from "../models/planning.model";
import { logger } from "../winston";
import { generateBarcodePNG } from "./barCode.service";
import PDFDocument from "pdfkit";

export class BarcodeGenerationService {
  /**
   * Generate barcode PDF for a batch
   * @param batchId Batch ID
   * @returns Buffer containing PDF with barcodes
   */
  async generateBatchBarcodePDF(batchId: string): Promise<Buffer> {
    try {
      logger.info(`Generating barcode PDF for batch ${batchId}`);

      // Find the batch
      const batch = await Batch.findOne({
        _id: batchId,
        isDeleted: false,
      }).lean();

      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      // Find all planning records for this batch
      const planningRecords = await mongoose
        .model<IPlanning>("Planning")
        .find({
          batchId: batchId,
          isDeleted: false,
        })
        .lean();

      if (!planningRecords || planningRecords.length === 0) {
        throw new Error(`No planning records found for batch ${batchId}`);
      }

      logger.info(
        `Found ${planningRecords.length} planning records for batch ${batchId}`
      );

      return await this.createBarcodePDF(batch, planningRecords);
    } catch (error) {
      logger.error(`Error generating barcode PDF for batch ${batchId}:`, error);
      throw error;
    }
  }

  /**
   * Create PDF document with barcodes
   * @param batch Batch data
   * @param planningRecords Planning records for the batch
   * @returns Buffer containing PDF
   */
  private async createBarcodePDF(
    batch: any,
    planningRecords: IPlanning[]
  ): Promise<Buffer> {
    // Create PDF with custom layout
    const doc = new PDFDocument({
      autoFirstPage: false,
      size: "A4",
      margin: 20,
      layout: "portrait",
    });

    // Create buffer stream to capture PDF output
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));

    // Promise to resolve when PDF is finished
    const finished = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    // Add first page
    doc.addPage();

    // Add batch header
    doc
      .fontSize(14)
      .font("Helvetica-Bold")
      .text(`Batch: ${batch.batchNumber}`, { align: "center" })
      .moveDown();

    // Set up grid layout for barcodes
    const layout = this.getLayoutConfig();
    let currentX = layout.startX;
    let currentY = doc.y;
    let itemsOnPage = 0;

    // Process each planning record
    for (let i = 0; i < planningRecords.length; i++) {
      const record = planningRecords[i];

      // Check if we need a new page
      if (itemsOnPage >= layout.maxItemsPerPage) {
        doc.addPage();
        currentX = layout.startX;
        currentY = layout.pageStartY;
        itemsOnPage = 0;
      }

      // Check if we need a new row
      if (itemsOnPage % layout.itemsPerRow === 0 && itemsOnPage > 0) {
        currentX = layout.startX;
        currentY += layout.itemHeight;
      }

      // Generate and add barcode to PDF
      await this.addBarcodeToPage(doc, record, currentX, currentY, layout);

      // Move to next column
      currentX += layout.itemWidth;
      itemsOnPage++;
    }

    // Finalize the PDF
    doc.end();
    return await finished;
  }

  /**
   * Add a single barcode to the PDF page
   * @param doc PDF document
   * @param record Planning record
   * @param x X position
   * @param y Y position
   * @param layout Layout configuration
   */
  private async addBarcodeToPage(
    doc: PDFKit.PDFDocument,
    record: IPlanning,
    x: number,
    y: number,
    layout: any
  ): Promise<void> {
    // Generate barcode image for the planning UID
    const barcodeImg = await generateBarcodePNG(record.uid, {
      bcid: "code128",
      scale: 3,
      height: 10,
      includetext: false,
    });

    // Draw cell border
    doc.rect(x, y, layout.itemWidth, layout.itemHeight).stroke();

    // Add product name (centered)
    doc
      .fontSize(10)
      .font("Helvetica-Bold")
      .text(record.product.name, x + 5, y + 5, {
        width: layout.itemWidth - 10,
        align: "center",
        height: 20,
      });

    // Add barcode image (centered)
    const imgWidth = Math.min(layout.itemWidth - 20, 200);
    doc.image(barcodeImg, x + (layout.itemWidth - imgWidth) / 2, y + 30, {
      fit: [imgWidth, 50],
      align: "center",
    });

    // Add UID text below barcode (centered)
    doc
      .fontSize(9)
      .font("Helvetica")
      .text(record.uid, x + 5, y + 85, {
        width: layout.itemWidth - 10,
        align: "center",
      });

    // Add small order ID reference at bottom of cell
    doc
      .fontSize(7)
      .font("Helvetica")
      .text(`Order: ${record.orderId}`, x + 5, y + 100, {
        width: layout.itemWidth - 10,
        align: "center",
      });
  }

  /**
   * Get layout configuration for PDF generation
   * @returns Layout configuration object
   */
  private getLayoutConfig() {
    return {
      itemsPerRow: 2,
      itemWidth: (595 - 40) / 2, // A4 width minus margins divided by items per row
      itemHeight: 125,
      startX: 20,
      pageStartY: 40,
      maxItemsPerPage: 8, // 4 rows of 2 items each
    };
  }

  /**
   * Generate barcode for individual items (future enhancement)
   * @param itemId Item ID
   * @param itemData Item data
   * @returns Buffer containing barcode image
   */
  async generateItemBarcode(itemId: string, itemData: any): Promise<Buffer> {
    try {
      return await generateBarcodePNG(itemId, {
        bcid: "code128",
        scale: 3,
        height: 10,
        includetext: true,
      });
    } catch (error) {
      logger.error(`Error generating barcode for item ${itemId}:`, error);
      throw error;
    }
  }
}
