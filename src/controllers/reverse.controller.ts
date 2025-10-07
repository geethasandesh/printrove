import { Request, Response } from "express";
import { ReverseService } from "../services/reverse.service";
import {
  ReturnStatus,
  ReverseReason,
  ReverseItemCondition,
} from "../models/reverse.model";
import { logger } from "../winston";

export class ReverseController {
  private returnService: ReverseService;

  constructor() {
    this.returnService = new ReverseService();
  }

  /**
   * Initiate a return request
   */
  initiateReturn = async (req: Request, res: Response) => {
    try {
      const { originalOrderId, customer, items, notes } = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      // Validate required fields
      if (!originalOrderId) {
        res.status(400).json({
          success: false,
          message: "Missing required field: originalOrderId",
        });
      }

      if (!customer || !customer.name || !customer.email) {
        res.status(400).json({
          success: false,
          message: "Missing customer information",
        });
      }

      if (!items || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({
          success: false,
          message: "No items provided for return",
        });
      }

      // Validate each item
      for (const item of items) {
        if (
          !item.productId ||
          !item.quantity ||
          item.quantity <= 0 ||
          !item.returnReason
        ) {
          res.status(400).json({
            success: false,
            message:
              "Each item must include productId, quantity, and returnReason",
          });
        }
      }

      const returnOrder = await this.returnService.initiateReturn({
        originalOrderId,
        customer,
        items,
        notes,
        userId,
      });

      res.status(201).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in initiateReturn controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to initiate return",
      });
    }
  };

  /**
   * Approve a return request
   */
  approveReturn = async (req: Request, res: Response) => {
    try {
      const { returnId } = req.params;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      const returnOrder = await this.returnService.approveReturn(
        returnId,
        userId
      );

      res.status(200).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in approveReturn controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to approve return",
      });
    }
  };

  /**
   * Mark a return as received
   */
  markReturnReceived = async (req: Request, res: Response) => {
    try {
      const { returnId } = req.params;
      const { returnManifestId } = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      if (!returnManifestId) {
        res.status(400).json({
          success: false,
          message: "Missing required field: returnManifestId",
        });
      }

      const returnOrder = await this.returnService.markReturnReceived(
        returnId,
        returnManifestId,
        userId
      );

      res.status(200).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in markReturnReceived controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to mark return as received",
      });
    }
  };

  /**
   * Process return inspection
   */
  processReturnInspection = async (req: Request, res: Response) => {
    try {
      const { returnId } = req.params;
      const items = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({
          success: false,
          message: "No inspection items provided",
        });
      }

      // Validate each item
      for (const item of items) {
        if (!item.productId || !item.condition || !item.dispositionDecision) {
          res.status(400).json({
            success: false,
            message:
              "Each item must include productId, condition, and dispositionDecision",
          });
        }

        // Validate condition
        if (!Object.values(ReverseItemCondition).includes(item.condition)) {
          res.status(400).json({
            success: false,
            message: `Invalid condition: ${item.condition}`,
          });
        }

        // Validate disposition decision
        if (
          !["RESTOCK", "REPAIR", "DISPOSE", "REFURBISH"].includes(
            item.dispositionDecision
          )
        ) {
          res.status(400).json({
            success: false,
            message: `Invalid disposition decision: ${item.dispositionDecision}`,
          });
        }

        // If restocking, bin number is required
        if (item.dispositionDecision === "RESTOCK" && !item.restockBinNumber) {
          res.status(400).json({
            success: false,
            message: "Restock bin number is required for RESTOCK disposition",
          });
        }
      }

      const returnOrder = await this.returnService.processReturnInspection(
        returnId,
        items,
        userId
      );

      res.status(200).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in processReturnInspection controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to process return inspection",
      });
    }
  };

  /**
   * Complete a return
   */
  completeReturn = async (req: Request, res: Response) => {
    try {
      const { returnId } = req.params;
      const { refundAmount } = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      if (refundAmount === undefined) {
        res.status(400).json({
          success: false,
          message: "Missing required field: refundAmount",
        });
      }

      const returnOrder = await this.returnService.completeReturn(
        returnId,
        refundAmount,
        userId
      );

      res.status(200).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in completeReturn controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to complete return",
      });
    }
  };

  /**
   * Reject a return
   */
  rejectReturn = async (req: Request, res: Response) => {
    try {
      const { returnId } = req.params;
      const { reason } = req.body;
      const userId = "system"; // Replace with actual user ID when authentication is implemented

      if (!reason) {
        res.status(400).json({
          success: false,
          message: "Missing required field: reason",
        });
      }

      const returnOrder = await this.returnService.rejectReturn(
        returnId,
        reason,
        userId
      );

      res.status(200).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in rejectReturn controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to reject return",
      });
    }
  };

  /**
   * Get returns with pagination
   */
  getReturns = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;
      const status = req.query.status as ReturnStatus;

      const result = await this.returnService.getReturns(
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
      logger.error("Error in getReturns controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch returns",
      });
    }
  };

  /**
   * Get a return by ID
   */
  getReturnById = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const returnOrder = await this.returnService.getReturnById(id);

      res.status(200).json({
        success: true,
        data: returnOrder,
      });
    } catch (error: any) {
      logger.error("Error in getReturnById controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch return",
      });
    }
  };

  /**
   * Get returns by original order ID
   */
  getReturnsByOrderId = async (req: Request, res: Response) => {
    try {
      const { orderId } = req.params;
      const returns = await this.returnService.getReturnsByOrderId(orderId);

      res.status(200).json({
        success: true,
        data: returns,
      });
    } catch (error: any) {
      logger.error("Error in getReturnsByOrderId controller:", error);
      res.status(400).json({
        success: false,
        message: error.message || "Failed to fetch returns",
      });
    }
  };
}
