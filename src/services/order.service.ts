import Order, { IOrder, IOrderVariant } from "../models/orders.model";
import ProductItem, { IProductItem } from "../models/productItem.model";
import { getNextSequence } from "../utils/sequence.helper";
import { logger } from "../winston";
import Planning from "../models/planning.model";
import { AuditHistoryService } from "./audit-history.service";
import { PlanningService } from "./planning.service";
import { Types } from "mongoose";

export class OrderService {
  private auditService: AuditHistoryService;
  private planningService: PlanningService;

  constructor() {
    this.auditService = new AuditHistoryService();
    this.planningService = new PlanningService();
  }

  async createOrder(orderData: Partial<IOrder>): Promise<IOrder> {
    const session = await Order.startSession();
    session.startTransaction();
    try {
      const orderId = await getNextSequence("order", "ORD");

      const mappedProducts = await this.mapAndValidateProducts(
        orderData.products || []
      );

      const order = new Order({
        ...orderData,
        products: mappedProducts,
        orderId,
        orderStatus: "Created",
        brandingImages: orderData.brandingImages || [],
      });

      const savedOrder = await order.save({ session });

      // 👇 Total quantity
      const totalQty = mappedProducts.reduce((sum, p) => sum + (p.qty || 0), 0);

      let counter = 1;
      const planningRecords = [];

      for (const product of mappedProducts) {
        for (let i = 0; i < (product.qty || 0); i++) {
          const uid = `${orderId}-${counter}-${totalQty}`;
          const planId = await getNextSequence("planning", "PLN");

          planningRecords.push({
            planId,
            uid,
            batchId: "",
            orderId,
            product: {
              id: product.id,
              sku: product.sku,
              name: product.sku,
            },
            planningStatus: "Packing",
            createdBy: "system",
            updatedBy: "system",
            isDeleted: false,
          });

          counter++;
        }
      }

      // Insert planning records
      await Planning.insertMany(planningRecords, { session });

      await session.commitTransaction();
      session.endSession();

      return savedOrder;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      logger.error("Error creating order with planning:", error);
      throw error;
    }
  }

  private async mapAndValidateProducts(
    products: IOrderVariant[]
  ): Promise<IOrderVariant[]> {
    if (!products || products.length === 0) {
      throw new Error("Order must contain at least one product");
    }

    const productIds = products.map((product) => product.id);

    const existingProducts = await ProductItem.find({
      _id: { $in: productIds },
    }).lean();

    if (existingProducts.length !== productIds.length) {
      const foundIds = existingProducts.map((p) => p._id.toString());
      const missingIds = productIds.filter((id) => !foundIds.includes(id));
      throw new Error(`Products with ids ${missingIds.join(", ")} not found`);
    }

    return products.map((product) => ({
      id: product.id,
      qty: product.qty,
      price: product.price,
      sku: product.sku || "",
      variants: product.variants || [],
      size: product.size,
      color: product.color,
      printLayers: product.printLayers || [],
    }));
  }

  async getOrders(page: number, limit: number, search?: string) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { orderId: { $regex: search, $options: "i" } },
          { "shippingAddress.fullName": { $regex: search, $options: "i" } },
          { "merchant.name": { $regex: search, $options: "i" } },
        ];
      }

      const skip = (page - 1) * limit;
      const [orders, total] = await Promise.all([
        Order.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Order.countDocuments(query),
      ]);

      return {
        data: orders,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching orders:", error);
      throw error;
    }
  }

  /**
   * Get order by ID with associated audit history for each UID
   * @param id Order ID
   * @returns Enhanced order object with audit history for each product
   */
  async getOrderById(id: string, includeAudit: boolean = false): Promise<any> {
    try {
      // Find the order
      const order = await Order.findOne({ _id: id, isDeleted: false }).lean();

      if (!order) {
        return null;
      }

      // If audit data is not requested, return the order as-is
      if (!includeAudit) {
        return order;
      }

      // Find all planning records for this order to get UIDs
      const planningRecords = await Planning.find({
        orderId: order.orderId,
        isDeleted: false,
      }).lean();

      // If we found planning records with UIDs, fetch their audit histories
      if (planningRecords && planningRecords.length > 0) {
        // Create a map to organize planning records by product ID for easy lookup
        const productToPlanningMap = new Map();

        // Group planning records by product ID
        planningRecords.forEach((record) => {
          if (record.product && record.product.id) {
            if (!productToPlanningMap.has(record.product.id)) {
              productToPlanningMap.set(record.product.id, []);
            }
            productToPlanningMap.get(record.product.id).push(record);
          }
        });

        // Fetch audit history for each UID and associate it with the corresponding product
        const productsWithAudit = await Promise.all(
          order.products.map(async (product) => {
            // Find planning records for this product
            const relatedPlanningRecords =
              productToPlanningMap.get(product.id) || [];

            // For each planning record, get its audit history
            const productAuditEntries = await Promise.all(
              relatedPlanningRecords.map(async (record: any) => {
                if (record.uid) {
                  // Get audit history for this UID
                  const auditHistory =
                    await this.auditService.getAuditHistoryByUID(
                      record.uid,
                      1,
                      50
                    );

                  // Create a timeline of events from the audit history
                  const timeline = auditHistory.data.map((entry) => ({
                    timestamp: entry.createdAt,
                    action: entry.action,
                    entityType: entry.entityType,
                    message: entry.message,
                    changedBy: entry.changedBy,
                    // Include additional fields as needed
                  }));

                  return {
                    uid: record.uid,
                    productId: record.product?.id,
                    productName: record.product?.name,
                    sku: record.product?.sku,
                    currentStatus: record.planningStatus,
                    binNumber: record.binNumber,
                    timeline: timeline,
                  };
                }
                return null;
              })
            );

            // Filter out null entries
            const validAuditEntries = productAuditEntries.filter(
              (entry) => entry !== null
            );

            // Return product with its audit entries
            return {
              ...product,
              auditEntries: validAuditEntries,
            };
          })
        );

        // Create enhanced order object with audit data
        const enhancedOrder = {
          ...order,
          products: productsWithAudit,
          auditSummary: {
            totalProducts: order.products.length,
            totalWithAudit: productsWithAudit.reduce(
              (count, product) =>
                count + (product.auditEntries.length > 0 ? 1 : 0),
              0
            ),
          },
        };

        return enhancedOrder;
      }

      // If no planning records found, return the original order
      return order;
    } catch (error) {
      logger.error("Error fetching order by id with audit data:", error);
      throw error;
    }
  }

  async updateOrderStatus(id: string, status: string): Promise<IOrder | null> {
    try {
      return await Order.findByIdAndUpdate(
        id,
        { $set: { orderStatus: status } },
        { new: true }
      );
    } catch (error) {
      logger.error("Error updating order status:", error);
      throw error;
    }
  }

  async deleteOrder(id: string) {
    try {
      return await Order.findByIdAndUpdate(
        id,
        { $set: { isDeleted: true } },
        { new: true }
      );
    } catch (error) {
      logger.error("Error deleting order:", error);
      throw error;
    }
  }

  async getAllOrders(): Promise<IOrder[]> {
    try {
      return await Order.find({ isDeleted: false })
        .sort({ createdAt: -1 })
        .lean();
    } catch (error) {
      logger.error("Error fetching all orders:", error);
      throw error;
    }
  }

  /**
   * Mark an order as fulfilled when all products are packed
   * @param orderId Order ID to mark as fulfilled
   * @param userId User ID who is performing the action
   * @returns Updated order information
   */
  async markOrderAsFulfilled(orderId: string, userId: string) {
    try {
      logger.info(`Marking order ${orderId} as fulfilled`);

      // Check if the order exists
      const order = await Order.findOne({
        _id: orderId,
        isDeleted: false,
      });

      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      // Check if the order is already fulfilled
      if (order.orderStatus === "Fulfilled") {
        return {
          success: true,
          message: "Order is already marked as fulfilled",
          data: order,
        };
      }

      // Update order status
      const updatedOrder = await Order.findByIdAndUpdate(
        orderId,
        {
          $set: {
            orderStatus: "Fulfilled",
            fulfilledAt: new Date(),
            fulfilledBy: userId,
            updatedAt: new Date(),
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Update associated planning records to mark them as fulfilled
      await this.updatePlanningStatusForOrder(orderId, userId);

      logger.info(`Successfully marked order ${orderId} as fulfilled`);

      return {
        success: true,
        message: "Order marked as fulfilled successfully",
        data: updatedOrder,
      };
    } catch (error: any) {
      logger.error(`Error marking order ${orderId} as fulfilled:`, error);
      throw error;
    }
  }

  /**
   * Update planning status for all records associated with an order
   * @param orderId Order ID to update planning records for
   * @param userId User ID who is performing the action
   */
  private async updatePlanningStatusForOrder(orderId: string, userId: string) {
    try {
      // Import Planning model at the top of the file
      const Planning = require("../models/planning.model").default;

      // Find all planning records for this order
      const planningRecords = await Planning.find({
        orderId: orderId,
        isDeleted: false,
        planningStatus: { $in: ["Packing", "QC"] }, // Only update records in Packing or QC status
      });

      if (!planningRecords || planningRecords.length === 0) {
        logger.info(`No planning records found for order ${orderId}`);
        return;
      }

      // Update each planning record to Fulfilled status
      const updatePromises = planningRecords.map((record: any) => {
        return Planning.findByIdAndUpdate(record._id, {
          $set: {
            planningStatus: "Fulfilled",
            updatedAt: new Date(),
            updatedBy: userId,
          },
        });
      });

      await Promise.all(updatePromises);

      logger.info(
        `Updated ${planningRecords.length} planning records to Fulfilled for order ${orderId}`
      );
    } catch (error) {
      logger.error(
        `Error updating planning records for order ${orderId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Check if all products in an order are packed
   * @param orderId Order ID to check
   * @returns Object indicating if all products are packed and order status
   */
  async checkOrderPackingStatus(orderId: string) {
    try {
      logger.info(`Checking packing status for order ${orderId}`);

      // Get the order
      const order = await Order.findOne({
        _id: orderId,
        isDeleted: false,
      }).lean();

      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      // If order is already fulfilled, return early
      if (order.orderStatus === "Fulfilled") {
        return {
          success: true,
          allProductsPacked: true,
          orderStatus: "Fulfilled",
          canMarkAsFulfilled: false,
          message: "Order is already fulfilled",
        };
      }

      // Import Planning model at the top of the file
      const Planning = require("../models/planning.model").default;

      // Find all planning records for this order
      const planningRecords = await Planning.find({
        orderId: order.orderId,
        isDeleted: false,
      }).lean();

      if (!planningRecords || planningRecords.length === 0) {
        return {
          success: true,
          allProductsPacked: false,
          orderStatus: order.orderStatus,
          canMarkAsFulfilled: false,
          message: "No planning records found for this order",
        };
      }

      // Check if all planning records are in "Packing" or "Fulfilled" status
      const allPacked = planningRecords.every(
        (record: any) =>
          record.planningStatus === "Packing" ||
          record.planningStatus === "Fulfilled"
      );

      return {
        success: true,
        allProductsPacked: allPacked,
        orderStatus: order.orderStatus,
        canMarkAsFulfilled: allPacked && order.orderStatus !== "Fulfilled",
        message: allPacked
          ? "All products are packed and ready for fulfillment"
          : "Some products are not yet packed",
      };
    } catch (error: any) {
      logger.error(
        `Error checking packing status for order ${orderId}:`,
        error
      );
      throw error;
    }
  }
  /**
   * Update order with Pragma data
   * @param orderId Order ID to update
   * @param pragmaData Pragma data to store in the order
   * @param userId User ID making the request
   * @returns Updated order information
   */
  async updateOrderWithPragmaData(
    orderId: string,
    pragmaData: any,
    userId: string
  ) {
    try {
      logger.info(`Updating order ${orderId} with Pragma data`);
      // Find the order
      const order = await Order.findOne({
        _id: orderId,
        isDeleted: false,
      });
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }
      // Prepare the update data
      const updateData = {
        pragmaOrderId: pragmaData.id || pragmaData.pragmaOrderId,
        pragmaSyncStatus: "synced",
        pragmaSyncedAt: new Date(),
        pragmaData: pragmaData, // Store the full Pragma data
        updatedAt: new Date(),
        updatedBy: userId,
      };
      // Update the order
      const updatedOrder = await Order.findByIdAndUpdate(
        orderId,
        { $set: updateData },
        { new: true }
      );
      logger.info(`Successfully updated order ${orderId} with Pragma data`);
      return {
        success: true,
        message: "Order updated with Pragma data successfully",
        data: updatedOrder,
      };
    } catch (error: any) {
      logger.error(`Error updating order ${orderId} with Pragma data:`, error);
      throw error;
    }
  }
}
