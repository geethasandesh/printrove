import mongoose from "mongoose";
import Planning, {
  IPlanning,
  PLANNING_STATUSES,
} from "../models/planning.model";
import Product from "../models/product.model";
import { getNextSequence } from "../utils/sequence.helper";
import { logger } from "../winston";
import { AuditHistoryService } from "./audit-history.service";
import Order from "../models/orders.model";
import PreviewStatus from "../models/previewStatus.model";

export class PlanningService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  async createPlanningRecords(
    batchId: string,
    orders: any[], // Replace with proper Order interface
    userId: string,
    session: mongoose.ClientSession
  ): Promise<IPlanning[]> {
    try {
      const planningRecordsToInsert: IPlanning[] = [];
      const updatedPlanningRecords: IPlanning[] = [];

      // Collect all unique SKUs from orders
      const productSkus = new Set<string>();
      orders.forEach((order) => {
        order.products.forEach((product: any) => {
          if (product.sku) {
            productSkus.add(product.sku);
          }
        });
      });

      // Fetch products based on variant configurations SKU
      const products = await Product.find({
        [`variantConfigurations`]: { $exists: true },
        isDeleted: false,
      }).session(session);

      // Create a mapping from SKU to product
      const skuToProductMap = new Map<string, any>();

      products.forEach((product) => {
        if (!product.variantConfigurations) return;

        Object.entries(product.variantConfigurations).forEach(
          ([variantKey, variantConfig]) => {
            if (
              variantConfig?.inventory?.sku &&
              productSkus.has(variantConfig.inventory.sku)
            ) {
              skuToProductMap.set(variantConfig.inventory.sku, {
                product,
                variantConfig,
              });
            }
          }
        );
      });

      // Process each order and create planning records
      for (const order of orders) {
        logger.info(`Processing order with ID: ${order.orderId}`);
        const products = order.products;

        for (let i = 0; i < products.length; i++) {
          const orderProduct = products[i];
          const sku = orderProduct.sku;

          if (!sku || !skuToProductMap.has(sku)) {
            logger.error(`Product not found for SKU: ${sku}`);
            continue;
          }

          const { product, variantConfig } = skuToProductMap.get(sku);
          const planId = await getNextSequence("planning", "PLN");
          const uid = `${order.orderId}-${i + 1}-${products.length}`;

          // Extract print type from variant configuration
          let printType = "Unknown";
          if (
            variantConfig &&
            variantConfig.printConfigurations &&
            variantConfig.printConfigurations.length > 0
          ) {
            printType = variantConfig.printConfigurations[0].name;
          }

          // Check if a planning record for this UID already exists
          logger.info(`Checking for existing planning record with UID: ${uid}`);
          const existing = await Planning.findOne({ uid }).session(session);
          if (existing) {
            // Update existing record's batchId and other relevant fields
            const oldValue = existing.toObject();
            const updated = await Planning.findByIdAndUpdate(
              existing._id,
              {
                $set: {
                  batchId: batchId.toString(),
                  orderId: order.orderId,
                  product: {
                    id: orderProduct.id,
                    sku: sku,
                    name: product.title,
                    printType: printType,
                  },
                  updatedBy: userId,
                },
              },
              { new: true, session }
            );
            if (updated) {
              updatedPlanningRecords.push(updated);
              // Audit update
              await this.auditService.logAudit({
                entityType: "planning",
                entityId: updated.id.toString(),
                uid: updated.uid,
                orderId: updated.orderId,
                action: "updated",
                changedBy: userId,
                oldValue,
                newValue: updated.toObject(),
                message: `Planning record updated with batch ${batchId}`,
                session,
              });
            }
          } else {
            const planningRecord = new Planning({
              planId,
              uid,
              batchId,
              orderId: order.orderId,
              product: {
                id: orderProduct.id,
                sku: sku,
                name: product.title,
                printType: printType,
              },
              planningStatus: "Received",
              createdBy: userId,
              updatedBy: userId,
            });
            planningRecordsToInsert.push(planningRecord);
          }
        }
      }

      // Insert new records if any
      let insertedRecords: IPlanning[] = [];
      if (planningRecordsToInsert.length) {
        insertedRecords = await Planning.insertMany(planningRecordsToInsert, {
          session,
        });

        // Audit created records
        const createAudits = insertedRecords.map((record) =>
          this.auditService.logAudit({
            entityType: "planning",
            entityId: record.id.toString(),
            uid: record.uid,
            orderId: record.orderId,
            action: "created",
            changedBy: userId,
            newValue: record.toObject(),
            message: `Planning record created with ID ${record.planId}`,
            session,
          })
        );
        await Promise.all(createAudits);
      }

      // Combine updated + inserted and return
      const savedRecords = [...updatedPlanningRecords, ...insertedRecords];
      return savedRecords;
    } catch (error) {
      logger.error("Error creating planning records:", error);
      throw error;
    }
  }

  async getPlanningRecords(page: number, limit: number, search?: string) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { planId: { $regex: search, $options: "i" } },
          { orderId: { $regex: search, $options: "i" } },
          { "product.name": { $regex: search, $options: "i" } },
        ];
      }

      const skip = (page - 1) * limit;
      const [records, total] = await Promise.all([
        Planning.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Planning.countDocuments(query),
      ]);

      return {
        data: records,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching planning records:", error);
      throw error;
    }
  }

  async updatePlanningStatus(
    id: string,
    newStatus: string,
    userId: string
  ): Promise<IPlanning | null> {
    try {
      const planning = await Planning.findById(id);
      if (!planning) {
        throw new Error("Planning record not found");
      }

      const currentStatusIndex = PLANNING_STATUSES.indexOf(
        planning.planningStatus
      );
      const newStatusIndex = PLANNING_STATUSES.indexOf(newStatus as any);

      if (newStatusIndex !== currentStatusIndex + 1) {
        throw new Error("Invalid status transition");
      }

      const oldStatus = planning.planningStatus;

      const updatedPlanning = await Planning.findByIdAndUpdate(
        id,
        {
          $set: {
            planningStatus: newStatus,
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Create audit entry for status change
      if (updatedPlanning) {
        await this.auditService.logAudit({
          entityType: "planning",
          entityId: id,
          uid: updatedPlanning.uid,
          orderId: updatedPlanning.orderId,
          action: "status_changed",
          changedBy: userId,
          oldValue: oldStatus,
          newValue: newStatus,
          message: `Status updated from ${oldStatus} to ${newStatus}`,
        });
      }

      return updatedPlanning;
    } catch (error) {
      logger.error("Error updating planning status:", error);
      throw error;
    }
  }

  async deletePlanning(id: string, userId: string) {
    try {
      const planning = await Planning.findById(id);
      if (!planning) {
        throw new Error("Planning record not found");
      }

      const updatedPlanning = await Planning.findByIdAndUpdate(
        id,
        {
          $set: {
            isDeleted: true,
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Create audit entry for deletion
      if (updatedPlanning) {
        await this.auditService.logAudit({
          entityType: "planning",
          entityId: id,
          uid: updatedPlanning.uid,
          orderId: updatedPlanning.orderId,
          action: "deleted",
          changedBy: userId,
          message: `Planning record marked as deleted`,
        });
      }

      return updatedPlanning;
    } catch (error) {
      logger.error("Error deleting planning record:", error);
      throw error;
    }
  }

  async getPlanningByOrderId(orderId: string) {
    try {
      if (!orderId) {
        throw new Error("Order ID is required");
      }

      const planningRecords = await Planning.find({
        orderId: orderId,
        isDeleted: false,
      })
        .select(
          "uid product.id product.name product.sku planningStatus binNumber"
        )
        .lean();

      // If additional price data is needed, you might need to join with products or lookup from an order service
      // For this example, I'm assuming we need to return the planning records with the fields requested

      if (!planningRecords.length) {
        logger.info(`No planning records found for order ID: ${orderId}`);
        return [];
      }

      logger.info(
        `Found ${planningRecords.length} planning records for order ID: ${orderId}`
      );
      return planningRecords;
    } catch (error) {
      logger.error(
        `Error fetching planning records for order ID ${orderId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get audit history for a planning record
   */
  async getPlanningAuditHistory(planningId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "planning",
        planningId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching audit history for planning ${planningId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get audit history for a UID across all processes
   */
  async getUidAuditHistory(uid: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryByUID(uid, page, limit);
    } catch (error) {
      logger.error(`Error fetching audit history for UID ${uid}:`, error);
      throw error;
    }
  }

  async getOrderDetailsByUID(uid: string) {
    try {
      const planning = await Planning.findOne({ uid, isDeleted: false }).lean();
      if (!planning) throw new Error("Planning record not found");

      const order = await Order.findOne({ orderId: planning.orderId }).lean(); // ✅ fix here
      if (!order) throw new Error("Order not found");

      const previewStatus = await PreviewStatus.findOne({
        planningId: planning._id,
      })
        .sort({ createdAt: -1 })
        .lean();

      return { planning, order, previewStatus };
    } catch (error) {
      logger.error(`Error fetching order details by UID ${uid}:`, error);
      throw error;
    }
  }
}
