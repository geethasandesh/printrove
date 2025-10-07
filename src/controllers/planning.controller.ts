import { Request, Response } from "express";
import { PlanningService } from "../services/planning.service";
import { logger } from "../winston";

export class PlanningController {
  private service: PlanningService;

  constructor() {
    this.service = new PlanningService();
  }

  getPlanningRecords = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.service.getPlanningRecords(page, limit, search);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error("Error fetching planning records:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch planning records",
      });
    }
  };

  updatePlanningStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { status } = req.body;
      const userId = ""; //req.user?.id;
      const planning = await this.service.updatePlanningStatus(
        req.params.id,
        status,
        userId
      );
      res.status(200).json({ success: true, data: planning });
    } catch (error: any) {
      logger.error("Error updating planning status:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update planning status",
      });
    }
  };

  deletePlanning = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = ""; //req.user?.id;
      const planning = await this.service.deletePlanning(req.params.id, userId);
      res.status(200).json({ success: true, data: planning });
    } catch (error: any) {
      logger.error("Error deleting planning record:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete planning record",
      });
    }
  };

  getPlanningByOrderId = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId } = req.params;
      logger.info("Fetching planning records for order ID:", orderId);

      if (!orderId) {
        res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
        return;
      }

      const planningRecords = await this.service.getPlanningByOrderId(orderId);

      res.status(200).json({
        success: true,
        data: planningRecords,
      });
    } catch (error: any) {
      logger.error("Error fetching planning records by order ID:", error);
      res.status(500).json({
        success: false,
        message:
          error.message || "Failed to fetch planning records for this order",
      });
    }
  };

  getOrderDetailsByUID = async (req: Request, res: Response): Promise<void> => {
  try {
    const { uid } = req.params;
    const result = await this.service.getOrderDetailsByUID(uid);
    res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    logger.error("Error fetching order details by UID:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch order details",
    });
  }
};
}
