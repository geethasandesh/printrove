import mongoose from "mongoose";
import Batch from "../models/batch.model";
import Planning from "../models/planning.model";
import Order from "../models/orders.model";
import { logger } from "../winston";
import { AuditHistoryService } from "./audit-history.service";

export class PackingService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  /**
   * Get all batches that are in "Kitting Completed" status
   * @returns List of batches ready for packing
   */
  async getPackingBatches() {
    try {
      // Find all batches in "Kitting Completed" status
      const batches = await Batch.find({
        batchStatus: "Kitting Completed",
        isDeleted: false,
      })
        .select("batchNumber type fromDate toDate createdAt batchStatus")
        .lean();

      // For each batch, count the orders and items
      const batchesWithCounts = await Promise.all(
        batches.map(async (batch) => {
          // Get all planning records for this batch
          const planningRecords = await Planning.find({
            batchId: batch._id,
            planningStatus: "Packing",
            isDeleted: false,
          }).lean();

          // Count distinct order IDs
          const distinctOrderIds = new Set(
            planningRecords.map((record) => record.orderId)
          );

          return {
            ...batch,
            totalOrders: distinctOrderIds.size,
            totalItems: planningRecords.length,
          };
        })
      );

      logger.info(
        `Found ${batches.length} batches in Kitting Completed status`
      );

      // Optional: Add audit for packing batches view
      await this.auditService.logAudit({
        entityType: "packing",
        entityId: "system",
        action: "batches_viewed",
        changedBy: "system",
        message: `Packing batches list viewed - ${batches.length} batches available`,
      });

      return {
        success: true,
        data: batchesWithCounts,
      };
    } catch (error) {
      logger.error("Error fetching packing batches:", error);
      throw error;
    }
  }

  /**
   * Get all orders from a batch that's ready for packing
   * @param batchId Batch ID
   * @returns Orders in the batch with their packing status
   */
  async getBatchOrders(batchId: string) {
    try {
      // Validate batchId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(batchId)) {
        throw new Error("Invalid batch ID format");
      }

      // Find the batch and verify its status
      const batch = await Batch.findById(batchId).lean();

      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      if (batch.batchStatus !== "Kitting Completed") {
        throw new Error(
          `Batch is not ready for packing. Current status: ${batch.batchStatus}`
        );
      }

      // Find all planning records in this batch that are in Packing status
      const planningRecords = await Planning.find({
        batchId,
        planningStatus: "Packing",
        isDeleted: false,
      }).lean();

      // Extract unique orderIds
      const orderIds = [
        ...new Set(planningRecords.map((record) => record.orderId)),
      ];

      // Get order details
      const orders = await Order.find({
        orderId: { $in: orderIds },
        isDeleted: false,
      }).lean();

      // Calculate packing status by checking if all items for an order have been packed
      const orderPackingStatus: { [key: string]: string } = {};

      // First, group planning records by order ID
      const recordsByOrderId = planningRecords.reduce(
        (acc: { [key: string]: typeof planningRecords }, record) => {
          if (!acc[record.orderId]) {
            acc[record.orderId] = [];
          }
          acc[record.orderId].push(record);
          return acc;
        },
        {} as { [key: string]: typeof planningRecords }
      );

      // Then determine packing status for each order
      Object.keys(recordsByOrderId).forEach((orderId) => {
        const records = recordsByOrderId[orderId];
        const packedRecords = records.filter(
          (record) => record.packedBy && record.packedAt
        );

        // Consider the order packed only if all items are packed
        orderPackingStatus[orderId] =
          packedRecords.length === records.length ? "Completed" : "Pending";
      });

      // Combine order info with item counts and packing status
      const ordersWithPackingInfo = orders.map((order) => {
        const orderItems = recordsByOrderId[order.orderId] || [];
        return {
          ...order,
          totalItems: orderItems.length,
          packingStatus: orderPackingStatus[order.orderId] || "Pending",
        };
      });

      logger.info(
        `Retrieved ${ordersWithPackingInfo.length} orders for batch ${batchId}`
      );

      // Add audit for batch orders view
      await this.auditService.logAudit({
        entityType: "packing",
        entityId: batchId,
        action: "batch_orders_viewed",
        changedBy: "system",
        message: `Packing orders viewed for batch ${batch.batchNumber} - ${ordersWithPackingInfo.length} orders`,
      });

      return {
        success: true,
        data: {
          batchDetails: batch,
          orders: ordersWithPackingInfo,
          count: ordersWithPackingInfo.length,
        },
      };
    } catch (error) {
      logger.error(`Error fetching orders for batch ${batchId}:`, error);
      throw error;
    }
  }

  /**
   * Mark an order as packed
   * @param orderId Order ID to mark as packed
   * @param batchId Batch ID containing the order
   * @param userId User who marked the order as packed
   * @returns Updated order info
   */
  async markOrderAsPacked(orderId: string, batchId: string, userId: string) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find all planning records for this order in this batch
      const planningRecords = await Planning.find({
        orderId,
        batchId,
        planningStatus: "Packing",
        isDeleted: false,
      })
        .session(session)
        .lean();

      if (planningRecords.length === 0) {
        throw new Error(
          `No packing records found for order ${orderId} in batch ${batchId}`
        );
      }

      // Get the batch for audit purposes
      const batch = await Batch.findById(batchId).session(session).lean();
      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      // Update all planning records to mark them as packed
      await Planning.updateMany(
        {
          orderId,
          batchId,
          planningStatus: "Packing",
          isDeleted: false,
        },
        {
          $set: {
            packedBy: userId,
            packedAt: new Date(),
            updatedBy: userId,
            updatedAt: new Date(),
          },
        }
      ).session(session);

      // Add audit entries for each planning record
      const auditPromises = planningRecords.map((record) =>
        this.auditService.logAudit({
          entityType: "packing",
          entityId: record._id.toString(),
          uid: record.uid,
          orderId: orderId,
          action: "item_packed",
          changedBy: userId,
          newValue: {
            packedBy: userId,
            packedAt: new Date(),
          },
          message: `Item (${
            record.product?.name || "Unknown"
          }) for order ${orderId} marked as packed`,
          session,
        })
      );

      await Promise.all(auditPromises);

      // Add audit for order packed
      await this.auditService.logAudit({
        entityType: "packing",
        entityId: "order-" + orderId,
        orderId: orderId,
        action: "order_packed",
        changedBy: userId,
        message: `Order ${orderId} with ${planningRecords.length} items marked as packed in batch ${batch.batchNumber}`,
        session,
      });

      // Check if all planning records in the batch are packed
      const unpacked = await Planning.countDocuments({
        batchId,
        planningStatus: "Packing",
        packedBy: { $exists: false },
        isDeleted: false,
      }).session(session);

      // If no unpacked records remain, update the batch status
      if (unpacked === 0) {
        const oldStatus = batch.batchStatus;

        await Batch.findByIdAndUpdate(batchId, {
          $set: {
            batchStatus: "Packing Completed",
            updatedBy: userId,
            updatedAt: new Date(),
          },
        }).session(session);

        logger.info(
          `All orders packed, batch ${batchId} marked as Packing Completed`
        );

        // Add audit for batch status change
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: batchId,
          action: "status_changed",
          changedBy: userId,
          oldValue: oldStatus,
          newValue: "Packing Completed",
          message: `Batch ${batch.batchNumber} status updated to Packing Completed`,
          session,
        });

        // Add audit for packing completion
        await this.auditService.logAudit({
          entityType: "packing",
          entityId: batchId,
          action: "batch_packed",
          changedBy: userId,
          message: `All orders in batch ${batch.batchNumber} completed packing`,
          session,
        });
      }

      await session.commitTransaction();

      return {
        success: true,
        message: `Order ${orderId} marked as packed successfully`,
        allPackingComplete: unpacked === 0,
      };
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error marking order ${orderId} as packed:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Get order packing details
   * @param orderId Order ID
   * @param batchId Batch ID
   * @returns Order details with packing status
   */
  async getOrderPackingDetails(orderId: string, batchId: string) {
    try {
      // Find the order
      const order = await Order.findOne({
        orderId,
        isDeleted: false,
      }).lean();

      if (!order) {
        throw new Error(`Order ${orderId} not found`);
      }

      // Find all planning records for this order in this batch
      const planningRecords = await Planning.find({
        orderId,
        batchId,
        planningStatus: "Packing",
        isDeleted: false,
      }).lean();

      // Determine overall packing status
      const packedItems = planningRecords.filter(
        (record) => record.packedBy && record.packedAt
      );
      const packingStatus =
        packedItems.length === planningRecords.length ? "Completed" : "Pending";

      // Get batch details for the audit
      const batch = await Batch.findById(batchId).lean();

      // Add audit for order packing details view
      await this.auditService.logAudit({
        entityType: "packing",
        entityId: "order-" + orderId,
        orderId: orderId,
        action: "packing_details_viewed",
        changedBy: "system",
        message: `Packing details viewed for order ${orderId} in batch ${
          batch?.batchNumber || batchId
        }`,
      });

      return {
        success: true,
        data: {
          order,
          planningRecords,
          packingStatus,
          totalItems: planningRecords.length,
          packedItems: packedItems.length,
        },
      };
    } catch (error) {
      logger.error(
        `Error fetching packing details for order ${orderId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get audit history for packing by batch
   * @param batchId Batch ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getPackingAuditHistoryByBatch(batchId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "packing",
        batchId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching packing audit history for batch ${batchId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get audit history for packing by order
   * @param orderId Order ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getPackingAuditHistoryByOrder(orderId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryByOrderId(orderId, page, limit);
    } catch (error) {
      logger.error(
        `Error fetching packing audit history for order ${orderId}:`,
        error
      );
      throw error;
    }
  }
}
