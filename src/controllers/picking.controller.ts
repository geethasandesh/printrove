import { Request, Response } from "express";
import { PickingService } from "../services/picking.service";
import { logger } from "../winston";

export class PickingController {
  private pickingService: PickingService;

  constructor() {
    this.pickingService = new PickingService();
  }

  /**
   * Create a picking for a batch
   */
  createPickingForBatch = async (req: Request, res: Response) => {
    try {
      const { batchId } = req.params;
      const userId = "system"; //req.user?.id || "system"; // Assuming user info is stored in req.user

      const picking = await this.pickingService.createPickingForBatch(
        batchId,
        userId
      );

      res.status(201).json({
        success: true,
        data: picking,
      });
    } catch (error: any) {
      logger.error("Error in createPickingForBatch controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to create picking for batch",
      });
    }
  };

  /**
   * Get all pickings with pagination
   */
  getPickings = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.pickingService.getPickings(page, limit, search);

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error: any) {
      logger.error("Error in getPickings controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch pickings",
      });
    }
  };

  /**
   * Get picking by ID
   */
  getPickingById = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const picking = await this.pickingService.getPickingById(id);
      logger.info(`Fetching picking with ID: ${id}`, { pocking: picking });
      if (!picking) {
        res.status(404).json({
          success: false,
          message: `Picking with ID ${id} not found`,
        });
      }

      res.status(200).json({
        success: true,
        data: picking,
      });
    } catch (error: any) {
      logger.error("Error in getPickingById controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch picking",
      });
    }
  };

  /**
   * Get the detailed status of a picking with product-level status
   * @route GET /picking/:id/status
   */
  getPickingStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const pickingService = new PickingService();
      const status = await pickingService.getPickingStatus(id);

      res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error: any) {
      logger.error(`Error getting picking status: ${error.message}`, { error });
      res.status(500).json({
        success: false,
        message: error.message || "Failed to get picking status",
      });
    }
  };

  /**
   * Mark a product as picked
   * @route POST /picking/:id/pick
   */
  markProductAsPicked = async (req: Request, res: Response): Promise<void> => {
    try {
      const { pickingId } = req.params;
      const { productId, variant, pickedQty, binNumber } = req.body;
      const userId = "system"; //req.user?.id || "system";

      // Validate required fields
      if (!productId || variant === undefined || !pickedQty || !binNumber) {
        res.status(400).json({
          success: false,
          message:
            "Missing required fields: productId, variant, pickedQty, binNumber",
        });
        return;
      }

      const pickingService = new PickingService();
      logger.info(`Marking product as picked for picking ID: ${pickingId}`, {
        pickingId: pickingId,
      });
      const result = await pickingService.markProductAsPicked(
        pickingId,
        productId,
        variant,
        pickedQty,
        binNumber,
        userId
      );

      res.status(200).json({
        success: true,
        data: result,
        message: "Product marked as picked successfully",
      });
    } catch (error: any) {
      logger.error(`Error marking product as picked: ${error.message}`, {
        error,
      });
      res.status(500).json({
        success: false,
        message: error.message || "Failed to mark product as picked",
      });
    }
  };

  /**
   * Mark a single product as picked
   */
  markProductAsPickedOld = async (req: Request, res: Response) => {
    try {
      const { pickingId } = req.params;
      logger.info(`Marking product as picked for picking ID: ${pickingId}`, {
        pickingId: pickingId,
      });

      const { productId, variant, pickedQty, binNumber } = req.body;
      const userId = "system"; //req.user?.id || "system";

      // Validate request body
      if (!productId || !variant || !pickedQty || !binNumber) {
        res.status(400).json({
          success: false,
          message:
            "Missing required fields: productId, variant, pickedQty, or binNumber",
        });
      }

      const pickingAction = await this.pickingService.markProductAsPicked(
        pickingId,
        productId,
        variant,
        pickedQty,
        binNumber,
        userId
      );

      res.status(200).json({
        success: true,
        data: pickingAction,
      });
    } catch (error: any) {
      logger.error("Error in markProductAsPicked controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to mark product as picked",
      });
    }
  };

  /**
   * Mark multiple products as picked
   */
  markMultipleProductsAsPicked = async (req: Request, res: Response) => {
    try {
      const { pickingId } = req.params;
      const { items } = req.body;
      const userId = "system"; //req.user?.id || "system";

      // Validate request body
      if (!items || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({
          success: false,
          message: "Items array is required and must not be empty",
        });
      }

      // Validate each item in the array
      for (const item of items) {
        if (
          !item.productId ||
          !item.variant ||
          !item.pickedQty ||
          !item.binNumber
        ) {
          res.status(400).json({
            success: false,
            message:
              "Each item must include productId, variant, pickedQty, and binNumber",
          });
        }
      }

      const pickingActions =
        await this.pickingService.markMultipleProductsAsPicked(
          pickingId,
          items,
          userId
        );

      res.status(200).json({
        success: true,
        data: pickingActions,
      });
    } catch (error: any) {
      logger.error("Error in markMultipleProductsAsPicked controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to mark products as picked",
      });
    }
  };

  /**
   * Complete a picking
   * @route PUT /picking/:id/complete
   */
  completePicking = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const userId = "system"; // req.user?.id || "system";

      logger.info(`Attempting to complete picking with ID: ${id}`);

      const result = await this.pickingService.completePicking(id, userId);

      if (result.removedOrders && result.removedOrders.length > 0) {
        logger.info(
          `Picking ${id} completed with ${result.removedOrders.length} orders removed due to partial fulfillment`
        );
      } else {
        logger.info(
          `Picking ${id} completed successfully with full fulfillment`
        );
      }

      res.status(200).json({
        success: true,
        data: result.picking,
        message: result.message,
        removedOrders: result.removedOrders || [],
      });
    } catch (error: any) {
      logger.error(`Error completing picking: ${error.message}`, { error });
      res.status(500).json({
        success: false,
        message: error.message || "Failed to complete picking",
      });
    }
  };
}
