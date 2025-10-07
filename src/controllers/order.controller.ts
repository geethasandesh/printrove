import { Request, Response } from "express";
import { OrderService } from "../services/order.service";
import { logger } from "../winston";
import ordersModel from "../models/orders.model";

export class OrderController {
  private service: OrderService;

  constructor() {
    this.service = new OrderService();
  }

  createOrder = async (req: Request, res: Response): Promise<void> => {
    try {
      const order = await this.service.createOrder(req.body);
      res.status(201).json({ success: true, data: order });
    } catch (error: any) {
      logger.error("Error creating order:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to create order",
      });
    }
  };

  getOrders = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.service.getOrders(page, limit, search);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error("Error fetching orders:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch orders",
      });
    }
  };

  /**
   * Get order by ID with audit history
   */
  getOrderById = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      logger.info(`Fetching order with ID: ${req.query.includeAudit}`);
      const includeAudit = req.query.includeAudit === "true"; // Optional query parameter to toggle audit inclusion

      const order = await this.service.getOrderById(id, includeAudit);

      if (!order) {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: order,
      });
    } catch (error: any) {
      logger.error(`Error getting order by ID: ${error.message}`);
      res.status(500).json({
        success: false,
        message: error.message || "Internal server error",
      });
    }
  };

  updateOrderStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { status } = req.body;
      const order = await this.service.updateOrderStatus(req.params.id, status);
      if (!order) {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }
      res.status(200).json({ success: true, data: order });
    } catch (error: any) {
      logger.error("Error updating order status:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to update order status",
      });
    }
  };

  deleteOrder = async (req: Request, res: Response): Promise<void> => {
    try {
      const order = await this.service.deleteOrder(req.params.id);
      if (!order) {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }
      res.status(200).json({ success: true, data: order });
    } catch (error: any) {
      logger.error("Error deleting order:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to delete order",
      });
    }
  };

  getAllOrders = async (req: Request, res: Response): Promise<void> => {
    try {
      const orders = await this.service.getAllOrders();
      res.status(200).json({
        success: true,
        data: orders,
      });
    } catch (error: any) {
      logger.error("Error fetching all orders:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch orders",
      });
    }
  };

  /**
   * Check if all products in an order are packed
   */
  checkOrderPackingStatus = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const orderId = req.params.id;

      if (!orderId) {
        res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
        return;
      }

      const result = await this.service.checkOrderPackingStatus(orderId);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error checking order packing status:", error);

      res.status(500).json({
        success: false,
        message: error.message || "Failed to check order packing status",
      });
    }
  };

  /**
   * Mark an order as fulfilled
   */
  markOrderAsFulfilled = async (req: Request, res: Response): Promise<void> => {
    try {
      const orderId = req.params.id;
      const userId = "system"; // Get user ID from authenticated request

      if (!orderId) {
        res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
        return;
      }

      const result = await this.service.markOrderAsFulfilled(orderId, userId);
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error marking order as fulfilled:", error);

      res.status(500).json({
        success: false,
        message: error.message || "Failed to mark order as fulfilled",
      });
    }
  };

  /**
   * Update order with Pragma data
   */
  updateOrderWithPragmaData = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    try {
      const orderId = req.params.id;
      const pragmaData = req.body;
      const userId = "system";

      if (!orderId) {
        res.status(400).json({
          success: false,
          message: "Order ID is required",
        });
        return;
      }

      if (!pragmaData || Object.keys(pragmaData).length === 0) {
        res.status(400).json({
          success: false,
          message: "Pragma data is required in request body",
        });
        return;
      }

      const result = await this.service.updateOrderWithPragmaData(
        orderId,
        pragmaData,
        userId
      );
      res.status(200).json(result);
    } catch (error: any) {
      logger.error("Error updating order with Pragma data:", error);

      res.status(500).json({
        success: false,
        message: error.message || "Failed to update order with Pragma data",
      });
    }
  };

  /**
   * Handle Pragma webhook
   */
  handlePragmaWebhook = async (req: Request, res: Response): Promise<void> => {
    try {
      const pragmaData = req.body;
      const orderReference = req.params.id; // Get order ID from path parameter

      logger.info(`Received Pragma webhook for order: ${orderReference}`);

      // Validate that we have the order reference
      if (!orderReference) {
        res.status(400).json({
          success: false,
          message: "Order reference is required in URL path",
        });
        return;
      }

      // Validate the webhook request
      if (!pragmaData || Object.keys(pragmaData).length === 0) {
        res.status(400).json({
          success: false,
          message: "Invalid webhook payload",
        });
        return;
      }

      // Extract Pragma order ID if available
      const pragmaOrderId = pragmaData.id || null;

      // Find the order using the path parameter as the primary reference
      // Also check by pragmaOrderId as a fallback
      const query: any = { isDeleted: false };

      // Build the query to check multiple possible fields
      const searchCriteria: Array<{
        orderId?: string;
        pragmaOrderId?: string;
      }> = [{ orderId: orderReference }];

      // Add pragmaOrderId to search if it exists
      if (pragmaOrderId) {
        searchCriteria.push({ pragmaOrderId: pragmaOrderId });
      }

      query.$or = searchCriteria;

      logger.debug(`Looking for order with query:`, query);

      // Find the order
      const order = await ordersModel.findOne(query);

      if (!order) {
        logger.error(
          `Order not found for reference: ${orderReference}, pragma ID: ${pragmaOrderId}`
        );
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }

      logger.info(`Found order: ${order.orderId || order._id}`);

      // Update the order with Pragma data
      const result = await this.service.updateOrderWithPragmaData(
        order.id.toString(),
        pragmaData,
        "system" // Webhooks are system-initiated
      );

      // Always return success to the webhook caller
      res.status(200).json({
        success: true,
        message: "Webhook processed successfully",
      });
    } catch (error: any) {
      logger.error("Error processing Pragma webhook:", error);

      // Still return 200 to prevent webhook retries
      // But include error information for debugging
      res.status(200).json({
        success: false,
        message: "Webhook received but encountered an error while processing",
        error: error.message,
      });
    }
  };
}
