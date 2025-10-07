import { Request, Response } from "express";
import { logger } from "../winston";
import { ReverseManifestService } from "../services/reverseManifest.service";

export class ReverseManifestController {
  private reverseManifestService: ReverseManifestService;

  constructor() {
    this.reverseManifestService = new ReverseManifestService();
  }

  /**
   * Create a new reverse manifest
   */
  createManifest = async (req: Request, res: Response) => {
    try {
      const { pickupPerson, pickupPersonNumber, shippingCompany } = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      // Validate required fields
      if (!pickupPerson || !pickupPersonNumber || !shippingCompany) {
        res.status(400).json({
          success: false,
          message:
            "Missing required fields: pickupPerson, pickupPersonNumber, or shippingCompany",
        });
      }

      const manifest = await this.reverseManifestService.createReverseManifest({
        pickupPerson,
        pickupPersonNumber,
        shippingCompany,
        userId,
      });

      res.status(201).json({
        success: true,
        data: {
          manifestId: manifest.manifestId,
          createdTime: manifest.createdTime,
          status: manifest.status,
        },
      });
    } catch (error: any) {
      logger.error("Error in createManifest controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to create reverse manifest",
      });
    }
  };

  /**
   * Get all reverse manifests with pagination
   */
  getManifests = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;
      const status = req.query.status as string;

      const result = await this.reverseManifestService.getReverseManifests(
        page,
        limit,
        search,
        status
      );

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error: any) {
      logger.error("Error in getManifests controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch reverse manifests",
      });
    }
  };

  /**
   * Get reverse manifest by ID
   */
  getManifestById = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const manifest = await this.reverseManifestService.getReverseManifestById(
        id
      );

      if (!manifest) {
        res.status(404).json({
          success: false,
          message: `Reverse manifest with ID ${id} not found`,
        });
      }

      res.status(200).json({
        success: true,
        data: manifest,
      });
    } catch (error: any) {
      logger.error("Error in getManifestById controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch reverse manifest",
      });
    }
  };

  /**
   * Scan an order without adding it to manifest
   */
  scanOrder = async (req: Request, res: Response) => {
    try {
      const { manifestId } = req.params;
      const { orderId } = req.body;
      const userId = "system"; // Replace with actual user ID

      if (!orderId) {
        res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
      }

      const result = await this.reverseManifestService.scanOrderForManifest(
        manifestId,
        orderId,
        userId,
        false // Don't attach order automatically
      );

      res.status(200).json({
        success: true,
        data: result,
        message: "Order scanned successfully",
      });
    } catch (error: any) {
      logger.error(`Error scanning order:`, error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to scan order",
      });
    }
  };

  /**
   * Add an order to a manifest
   */
  addOrder = async (req: Request, res: Response) => {
    try {
      const { manifestId } = req.params;
      const { orderId } = req.body;
      const userId = "system"; // Replace with actual user ID

      if (!orderId) {
        res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
      }

      const manifest = await this.reverseManifestService.addOrderToManifest(
        manifestId,
        orderId,
        userId
      );

      res.status(200).json({
        success: true,
        data: manifest,
        message: `Order ${orderId} added to manifest successfully`,
      });
    } catch (error: any) {
      logger.error(`Error adding order to manifest:`, error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to add order to manifest",
      });
    }
  };

  /**
   * Remove an order from a manifest
   */
  removeOrder = async (req: Request, res: Response) => {
    try {
      const { manifestId, orderId } = req.params;
      const userId = "system"; // Replace with actual user ID

      const manifest =
        await this.reverseManifestService.removeOrderFromManifest(
          manifestId,
          orderId,
          userId
        );

      res.status(200).json({
        success: true,
        data: manifest,
        message: `Order ${orderId} removed from manifest successfully`,
      });
    } catch (error: any) {
      logger.error(`Error removing order from manifest:`, error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to remove order from manifest",
      });
    }
  };

  /**
   * Update product inventory types for an order in a reverse manifest
   */
  updateOrderProducts = async (req: Request, res: Response) => {
    try {
      const { manifestId, orderId } = req.params;
      const products = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      // Validate products array
      if (!Array.isArray(products) || products.length === 0) {
        res.status(400).json({
          success: false,
          message: "Products must be a non-empty array",
        });
      }

      // Validate each product
      for (const product of products) {
        if (
          !product.productId ||
          typeof product.quantity !== "number" ||
          !product.inventoryType
        ) {
          res.status(400).json({
            success: false,
            message:
              "Each product must include productId, quantity, and inventoryType",
          });
        }
      }

      const result = await this.reverseManifestService.updateOrderProducts(
        manifestId,
        orderId,
        products,
        userId
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      logger.error("Error in updateOrderProducts controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to update order products",
      });
    }
  };

  /**
   * Complete a reverse manifest
   */
  completeManifest = async (req: Request, res: Response) => {
    try {
      const { manifestId } = req.params;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      const result = await this.reverseManifestService.completeReverseManifest(
        manifestId,
        userId
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      logger.error("Error in completeManifest controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to complete reverse manifest",
      });
    }
  };

  /**
   * Delete a reverse manifest (soft delete)
   */
  deleteManifest = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      const result = await this.reverseManifestService.deleteReverseManifest(
        id,
        userId
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error: any) {
      logger.error("Error in deleteManifest controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to delete reverse manifest",
      });
    }
  };

  /**
   * Reset an order's processed status
   */
  resetOrderProcessedStatus = async (req: Request, res: Response) => {
    try {
      const { manifestId, orderId } = req.params;
      const userId = "system"; // Replace with actual user ID

      const manifest =
        await this.reverseManifestService.resetOrderProcessedStatus(
          manifestId,
          orderId,
          userId
        );

      res.status(200).json({
        success: true,
        data: manifest,
        message: `Reset processed status for order ${orderId} successfully`,
      });
    } catch (error: any) {
      logger.error(`Error resetting order processed status:`, error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to reset order processed status",
      });
    }
  };

  /**
   * Scan an order and add it to the manifest in one step
   */
  scanOrderForManifest = async (req: Request, res: Response) => {
    try {
      const { manifestId } = req.params;
      const { orderId } = req.body;
      const userId = "system"; // Replace with actual user ID

      if (!orderId) {
        return res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
      }

      // First scan the order to validate it exists
      const scanResult = await this.reverseManifestService.scanOrderForManifest(
        manifestId,
        orderId,
        userId,
        true // Attach order automatically
      );

      res.status(200).json({
        success: true,
        data: scanResult,
        message: `Order ${orderId} scanned and added to manifest successfully`,
      });
    } catch (error: any) {
      logger.error(`Error scanning and adding order to manifest:`, error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to scan and add order to manifest",
      });
    }
  };
}
