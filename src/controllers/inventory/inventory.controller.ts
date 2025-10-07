import { Request, Response } from "express";
import { InventoryAdjustmentService } from "../../services/inventory/inventoryAdjustment.service";
import {
  StockAdjustmentRequestDto,
  CycleCountConfirmRequestDto,
} from "../../types/inventoryAdjustmentType";

export class InventoryController {
  private inventoryService: InventoryAdjustmentService;

  constructor() {
    this.inventoryService = new InventoryAdjustmentService();
  }

  /**
   * Get all available bins
   */
  getAllBins = async (req: Request, res: Response) => {
    try {
      const bins = await this.inventoryService.getAllBins();
      res.status(200).json({ success: true, data: bins });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error fetching bins",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  /**
   * Get stock entries for selected bins
   */
  getStockByBins = async (req: Request, res: Response) => {
    try {
      const { binIds } = req.query;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      // Parse binIds if provided as a string
      let binIdsArray: string[] = [];
      if (binIds) {
        binIdsArray = Array.isArray(binIds)
          ? (binIds as string[])
          : JSON.parse(binIds as string);
      }

      const stockEntries = await this.inventoryService.getStockByBins(
        binIdsArray,
        page,
        limit
      );

      res.status(200).json({
        success: true,
        ...stockEntries,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error fetching stock entries",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  /**
   * Adjust stock quantities
   */
  adjustStock = async (req: Request, res: Response) => {
    try {
      const { items } = req.body as StockAdjustmentRequestDto;

      // Get user from request or use a default
      const adjustedBy = req.body.adjustedBy || "system";

      const adjustments = await this.inventoryService.adjustStock(
        items,
        adjustedBy
      );

      res.status(200).json({
        success: true,
        message: "Stock adjusted successfully",
        data: adjustments,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error adjusting stock",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  /**
   * Get random stock entries for cycle count
   */
  getCycleCountSamples = async (req: Request, res: Response) => {
    try {
      const count = parseInt(req.query.count as string) || 10;

      const samples = await this.inventoryService.getCycleCountSamples(count);

      res.status(200).json({
        success: true,
        data: samples,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error getting cycle count samples",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  /**
   * Confirm cycle count adjustments
   */
  confirmCycleCount = async (req: Request, res: Response) => {
    try {
      const { items } = req.body as CycleCountConfirmRequestDto;

      // Get user from request or use a default
      const adjustedBy = req.body.adjustedBy || "system";

      const adjustments = await this.inventoryService.confirmCycleCount(
        items,
        adjustedBy
      );

      res.status(200).json({
        success: true,
        message: "Cycle count confirmed successfully",
        data: adjustments,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error confirming cycle count",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  /**
   * Get adjustment history
   */
  getAdjustmentHistory = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const type = req.query.type as "MANUAL" | "CYCLE_COUNT" | undefined;

      const history = await this.inventoryService.getAdjustmentHistory(
        page,
        limit,
        type
      );

      res.status(200).json({
        success: true,
        ...history,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Error fetching adjustment history",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
}
