import { Request, Response } from "express";
import { ROPService } from "../services/rop.service";
import { asyncHandler } from "../middleware/async.handler";
import { logger } from "../winston";

export class ROPController {
  private ropService: ROPService;

  constructor() {
    this.ropService = new ROPService();
  }

  /**
   * Calculate ROP for all products
   */
  calculateROPForAll = asyncHandler(async (req: Request, res: Response) => {
    const results = await this.ropService.calculateROPForAllProducts();

    res.status(200).json({
      success: true,
      message: "ROP calculated successfully",
      count: results.length,
      data: results,
    });
  });

  /**
   * Get products that need reordering
   */
  getProductsToOrder = asyncHandler(async (req: Request, res: Response) => {
    const products = await this.ropService.getProductsToOrder();

    res.status(200).json({
      success: true,
      count: products.length,
      data: products,
    });
  });

  /**
   * Get pending ROP orders with pagination
   */
  getPendingROPOrders = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;

    const result = await this.ropService.getPendingROPOrders(page, limit);

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  /**
   * Update ROP order quantity (manual adjustment)
   */
  updateROPOrderQuantity = asyncHandler(
    async (req: Request, res: Response) => {
      const { id } = req.params;
      const { adjustedQuantity } = req.body;

      if (!adjustedQuantity || adjustedQuantity < 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid adjusted quantity",
        });
      }

      const ropOrder = await this.ropService.updateROPOrderQuantity(
        id,
        adjustedQuantity
      );

      res.status(200).json({
        success: true,
        message: "Quantity updated successfully",
        data: ropOrder,
      });
    }
  );

  /**
   * Update vendor split allocation
   */
  updateVendorSplit = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { vendorSplits } = req.body;

    if (!vendorSplits || !Array.isArray(vendorSplits)) {
      return res.status(400).json({
        success: false,
        message: "Invalid vendor splits data",
      });
    }

    const ropOrder = await this.ropService.updateVendorSplit(id, vendorSplits);

    res.status(200).json({
      success: true,
      message: "Vendor splits updated successfully",
      data: ropOrder,
    });
  });

  /**
   * Create POs from selected ROP items
   */
  createPOsFromROP = asyncHandler(async (req: Request, res: Response) => {
    const { ropOrderIds } = req.body;

    if (!ropOrderIds || !Array.isArray(ropOrderIds) || ropOrderIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No ROP order IDs provided",
      });
    }

    const createdPOs = await this.ropService.createPOsFromROPItems(ropOrderIds);

    res.status(201).json({
      success: true,
      message: `Created ${createdPOs.length} draft purchase order(s)`,
      count: createdPOs.length,
      data: createdPOs,
    });
  });

  /**
   * Record sales data manually (for testing or corrections)
   */
  recordSalesData = asyncHandler(async (req: Request, res: Response) => {
    const { sku, productId, variantKey, quantity, date, source, orderId } =
      req.body;

    if (!sku || !productId || !variantKey || !quantity) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    await this.ropService.recordSalesData(
      sku,
      productId,
      variantKey,
      quantity,
      date ? new Date(date) : new Date(),
      source || "manual_adjustment",
      orderId
    );

    res.status(201).json({
      success: true,
      message: "Sales data recorded successfully",
    });
  });
}

