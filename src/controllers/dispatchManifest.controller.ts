import { Request, Response } from "express";
import { logger } from "../winston";
import { DispatchManifestService } from "../services/dispatchManifest.service";

export class DispatchManifestController {
  private service: DispatchManifestService;

  constructor() {
    this.service = new DispatchManifestService();
  }

  /**
   * Create a new dispatch manifest
   */
  createDispatchManifest = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const data = req.body;
      const userId = "system";

      // Validate required fields
      const requiredFields = [
        "pickupPerson",
        "pickupPersonNumber",
        "shippingCompany",
      ];
      const missingFields = requiredFields.filter((field) => !data[field]);

      if (missingFields.length > 0) {
        res.status(400).json({
          success: false,
          message: `Required fields missing: ${missingFields.join(", ")}`,
        });
        return;
      }

      const result = await this.service.createDispatchManifest(data, userId);

      res.status(201).json({
        success: true,
        message: "Dispatch manifest created successfully",
        data: result,
      });
    } catch (error: any) {
      logger.error("Error in createDispatchManifest controller:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to create dispatch manifest",
      });
    }
  };

  /**
   * Get paginated list of dispatch manifests
   */
  getDispatchManifests = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt((req.query.page as string) || "1");
      const limit = parseInt((req.query.limit as string) || "10");
      const search = (req.query.search as string) || "";

      const result = await this.service.getDispatchManifests(
        page,
        limit,
        search
      );

      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error in getDispatchManifests controller:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to retrieve dispatch manifests",
      });
    }
  };

  /**
   * Update orders associated with a dispatch manifest
   */
  updateDispatchOrders = async (req: Request, res: Response): Promise<void> => {
    try {
      const { manifestId, orderIds } = req.body;
      const userId = "system";

      // Basic validation
      if (!manifestId) {
        res.status(400).json({
          success: false,
          message: "Manifest ID is required",
        });
        return;
      }

      if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
        res.status(400).json({
          success: false,
          message: "At least one order ID is required",
        });
        return;
      }

      // Process string orderIds if provided as comma-separated
      const processedOrderIds = orderIds.flatMap((id: any) =>
        typeof id === "string" ? id.split(",").map((s) => s.trim()) : [id]
      );

      const result = await this.service.updateDispatchOrders(
        { manifestId, orderIds: processedOrderIds },
        userId
      );

      res.status(200).json({
        success: true,
        message: "Dispatch manifest orders updated successfully",
        data: result,
      });
    } catch (error: any) {
      logger.error("Error in updateDispatchOrders controller:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update dispatch manifest orders",
      });
    }
  };

  /**
   * Get a dispatch manifest by ID
   */
  getDispatchManifestById = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const manifestId = req.params.id;

      if (!manifestId) {
        res.status(400).json({
          success: false,
          message: "Manifest ID is required",
        });
        return;
      }

      const manifest = await this.service.getDispatchManifestById(manifestId);

      if (!manifest) {
        res.status(404).json({
          success: false,
          message: `Dispatch manifest with ID ${manifestId} not found`,
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: manifest,
      });
    } catch (error: any) {
      logger.error("Error in getDispatchManifestById controller:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to retrieve dispatch manifest",
      });
    }
  };

  /**
   * Update the status of a dispatch manifest
   */
  updateManifestStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { manifestId, status } = req.body;
      const userId = "system";

      // Basic validation
      if (!manifestId) {
        res.status(400).json({
          success: false,
          message: "Manifest ID is required",
        });
        return;
      }

      if (!status) {
        res.status(400).json({
          success: false,
          message: "Status is required",
        });
        return;
      }

      const result = await this.service.updateManifestStatus(
        manifestId,
        status,
        userId
      );

      res.status(200).json({
        success: true,
        message: `Dispatch manifest status updated to ${status} successfully`,
        data: result,
      });
    } catch (error: any) {
      logger.error("Error in updateManifestStatus controller:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update dispatch manifest status",
      });
    }
  };
}
