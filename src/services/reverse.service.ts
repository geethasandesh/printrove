import mongoose from "mongoose";
import ReturnOrder, {
  ReturnStatus,
  ReverseReason,
  ReverseItemCondition,
} from "../models/reverse.model";
import Order from "../models/orders.model";
import Product from "../models/product.model";
import stockModel from "../models/stock.model";
import { logger } from "../winston";
import crypto from "crypto";

export class ReverseService {
  /**
   * Create a new return request for an order
   */
  async initiateReturn(data: {
    originalOrderId: string;
    customer: {
      id?: string;
      name: string;
      email: string;
      phone?: string;
    };
    items: Array<{
      productId: string;
      quantity: number;
      returnReason: ReverseReason;
      notes?: string;
    }>;
    notes?: string;
    userId: string;
  }) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Generate a unique return ID using crypto for secure random number
      const randomPart = String(crypto.randomInt(0, 100000)).padStart(5, "0");
      const returnId = `RET${new Date().getFullYear()}${String(
        new Date().getMonth() + 1
      ).padStart(2, "0")}${randomPart}`;

      // Find original order to validate and get product details
      const originalOrder = await Order.findOne({
        orderId: data.originalOrderId,
        isDeleted: false,
      })
        .populate("products.id")
        .session(session);

      if (!originalOrder) {
        throw new Error(`Original order ${data.originalOrderId} not found`);
      }

      // Validate and enrich return items with product details
      const returnItems = await Promise.all(
        data.items.map(async (item) => {
          // Find product in original order
          const orderProduct = originalOrder.products.find(
            (p) => p.id.toString() === item.productId
          );

          if (!orderProduct) {
            throw new Error(
              `Product ${item.productId} not found in original order ${data.originalOrderId}`
            );
          }

          if (item.quantity > orderProduct.qty) {
            throw new Error(
              `Return quantity (${item.quantity}) exceeds ordered quantity (${
                orderProduct.qty
              }) for product ${orderProduct.id || "Unknown"}`
            );
          }

          // Get product details
          const product = orderProduct.id;

          return {
            productId: item.productId,
            sku: orderProduct.sku || "Unknown",
            productName: product || "Unknown Product",
            quantity: item.quantity,
            returnReason: item.returnReason,
            condition: ReverseItemCondition.UNOPENED, // Default condition to be updated after inspection
            notes: item.notes || "",
          };
        })
      );

      // Create return order
      const returnOrder = new ReturnOrder({
        returnId,
        originalOrderId: data.originalOrderId,
        customer: data.customer,
        initiatedDate: new Date(),
        status: ReturnStatus.INITIATED,
        items: returnItems,
        notes: data.notes,
        createdBy: data.userId,
        updatedBy: data.userId,
      });

      await returnOrder.save({ session });

      // Update original order status to reflect return process
      await Order.updateOne(
        { orderId: data.originalOrderId },
        {
          $set: {
            orderStatus: "ReturnInitiated",
            updatedBy: data.userId,
          },
        },
        { session }
      );

      await session.commitTransaction();

      logger.info(
        `Created new return order with ID: ${returnId} for order ${data.originalOrderId}`
      );

      return returnOrder;
    } catch (error) {
      await session.abortTransaction();
      logger.error("Error initiating return:", error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Approve a return request
   */
  async approveReturn(returnId: string, userId: string) {
    try {
      const returnOrder = await ReturnOrder.findOne({
        returnId,
        isDeleted: false,
      });

      if (!returnOrder) {
        throw new Error(`Return order ${returnId} not found`);
      }

      if (returnOrder.status !== ReturnStatus.INITIATED) {
        throw new Error(`Return order ${returnId} is not in INITIATED status`);
      }

      returnOrder.status = ReturnStatus.APPROVED;
      returnOrder.updatedBy = userId;

      await returnOrder.save();

      logger.info(`Approved return order ${returnId}`);

      return returnOrder;
    } catch (error) {
      logger.error(`Error approving return:`, error);
      throw error;
    }
  }

  /**
   * Mark a return as received
   */
  async markReturnReceived(
    returnId: string,
    returnManifestId: string,
    userId: string
  ) {
    try {
      const returnOrder = await ReturnOrder.findOne({
        returnId,
        isDeleted: false,
      });

      if (!returnOrder) {
        throw new Error(`Return order ${returnId} not found`);
      }

      if (returnOrder.status !== ReturnStatus.APPROVED) {
        throw new Error(`Return order ${returnId} is not in APPROVED status`);
      }

      returnOrder.status = ReturnStatus.RECEIVED;
      returnOrder.returnManifestId = returnManifestId;
      returnOrder.receivedDate = new Date();
      returnOrder.updatedBy = userId;

      await returnOrder.save();

      logger.info(
        `Marked return order ${returnId} as received in manifest ${returnManifestId}`
      );

      return returnOrder;
    } catch (error) {
      logger.error(`Error marking return as received:`, error);
      throw error;
    }
  }

  /**
   * Process inspection results for returned items
   */
  async processReturnInspection(
    returnId: string,
    items: Array<{
      productId: string;
      condition: ReverseItemCondition;
      dispositionDecision: "RESTOCK" | "REPAIR" | "DISPOSE" | "REFURBISH";
      restockBinNumber?: string;
      inspectionNotes?: string;
    }>,
    userId: string
  ) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const returnOrder = await ReturnOrder.findOne({
        returnId,
        isDeleted: false,
      }).session(session);

      if (!returnOrder) {
        throw new Error(`Return order ${returnId} not found`);
      }

      if (returnOrder.status !== ReturnStatus.RECEIVED) {
        throw new Error(`Return order ${returnId} is not in RECEIVED status`);
      }

      // Process each item's inspection results
      for (const inspectionItem of items) {
        const itemIndex = returnOrder.items.findIndex(
          (item) => item.productId.toString() === inspectionItem.productId
        );

        if (itemIndex === -1) {
          throw new Error(
            `Product ${inspectionItem.productId} not found in return order ${returnId}`
          );
        }

        // Update item with inspection results
        returnOrder.items[itemIndex].condition = inspectionItem.condition;
        returnOrder.items[itemIndex].dispositionDecision =
          inspectionItem.dispositionDecision;
        returnOrder.items[itemIndex].inspectionNotes =
          inspectionItem.inspectionNotes;

        // If restocking, update bin number and add to inventory
        if (
          inspectionItem.dispositionDecision === "RESTOCK" &&
          inspectionItem.restockBinNumber
        ) {
          returnOrder.items[itemIndex].restockBinNumber =
            inspectionItem.restockBinNumber;

          // Add to stock
          await this.updateStock(
            inspectionItem.productId,
            inspectionItem.restockBinNumber,
            returnOrder.items[itemIndex].quantity,
            userId,
            session
          );
        }
      }

      // Update status
      returnOrder.status = ReturnStatus.INSPECTED;
      returnOrder.inspectedDate = new Date();
      returnOrder.updatedBy = userId;

      await returnOrder.save({ session });

      await session.commitTransaction();

      logger.info(`Processed inspection for return order ${returnId}`);

      return returnOrder;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error processing return inspection:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Complete a return order and process refund if needed
   */
  async completeReturn(returnId: string, refundAmount: number, userId: string) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const returnOrder = await ReturnOrder.findOne({
        returnId,
        isDeleted: false,
      }).session(session);

      if (!returnOrder) {
        throw new Error(`Return order ${returnId} not found`);
      }

      if (returnOrder.status !== ReturnStatus.INSPECTED) {
        throw new Error(`Return order ${returnId} is not in INSPECTED status`);
      }

      // Update original order
      await Order.updateOne(
        { orderId: returnOrder.originalOrderId },
        {
          $set: {
            orderStatus: "Returned",
            updatedBy: userId,
          },
        },
        { session }
      );

      // Update return order
      returnOrder.status = ReturnStatus.COMPLETED;
      returnOrder.completedDate = new Date();
      returnOrder.refundAmount = refundAmount;
      returnOrder.refundProcessed = true;
      returnOrder.updatedBy = userId;

      await returnOrder.save({ session });

      await session.commitTransaction();

      logger.info(
        `Completed return order ${returnId} with refund amount ${refundAmount}`
      );

      return returnOrder;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error completing return:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Reject a return
   */
  async rejectReturn(returnId: string, reason: string, userId: string) {
    try {
      const returnOrder = await ReturnOrder.findOne({
        returnId,
        isDeleted: false,
      });

      if (!returnOrder) {
        throw new Error(`Return order ${returnId} not found`);
      }

      // Only returns in INITIATED or APPROVED status can be rejected
      if (
        ![ReturnStatus.INITIATED, ReturnStatus.APPROVED].includes(
          returnOrder.status
        )
      ) {
        throw new Error(
          `Return order ${returnId} cannot be rejected in ${returnOrder.status} status`
        );
      }

      returnOrder.status = ReturnStatus.REJECTED;
      returnOrder.notes = returnOrder.notes
        ? `${returnOrder.notes}\nRejection reason: ${reason}`
        : `Rejection reason: ${reason}`;
      returnOrder.updatedBy = userId;

      await returnOrder.save();

      // Update original order status
      await Order.updateOne(
        { orderId: returnOrder.originalOrderId },
        {
          $set: {
            orderStatus: "Delivered", // Reset to delivered status
            updatedBy: userId,
          },
        }
      );

      logger.info(`Rejected return order ${returnId}: ${reason}`);

      return returnOrder;
    } catch (error) {
      logger.error(`Error rejecting return:`, error);
      throw error;
    }
  }

  /**
   * Get returns with pagination
   */
  async getReturns(
    page = 1,
    limit = 10,
    search?: string,
    status?: ReturnStatus
  ) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { returnId: { $regex: search, $options: "i" } },
          { originalOrderId: { $regex: search, $options: "i" } },
          { "customer.name": { $regex: search, $options: "i" } },
          { "customer.email": { $regex: search, $options: "i" } },
        ];
      }

      if (status) {
        query.status = status;
      }

      const skip = (page - 1) * limit;
      const [returns, total] = await Promise.all([
        ReturnOrder.find(query)
          .sort({ initiatedDate: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        ReturnOrder.countDocuments(query),
      ]);

      return {
        data: returns,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching returns:", error);
      throw error;
    }
  }

  /**
   * Get a return by ID
   */
  async getReturnById(returnId: string) {
    try {
      const returnOrder = await ReturnOrder.findOne({
        returnId,
        isDeleted: false,
      }).lean();

      if (!returnOrder) {
        throw new Error(`Return order ${returnId} not found`);
      }

      return returnOrder;
    } catch (error) {
      logger.error(`Error getting return by ID:`, error);
      throw error;
    }
  }

  /**
   * Get returns by original order ID
   */
  async getReturnsByOrderId(orderId: string) {
    try {
      const returns = await ReturnOrder.find({
        originalOrderId: orderId,
        isDeleted: false,
      }).lean();

      return returns;
    } catch (error) {
      logger.error(`Error getting returns by order ID:`, error);
      throw error;
    }
  }

  /**
   * Update stock levels for returned items
   */
  private async updateStock(
    productId: string,
    binNumber: string,
    quantity: number,
    userId: string,
    session: mongoose.ClientSession
  ) {
    // Check if stock record exists
    let stockRecord = await stockModel
      .findOne({
        productId,
        binNumber,
        isDeleted: false,
      })
      .session(session);

    if (stockRecord) {
      // Update existing stock
      await stockModel
        .updateOne(
          { _id: stockRecord._id },
          {
            $inc: { qty: quantity },
            $set: { updatedBy: userId },
          }
        )
        .session(session);

      logger.info(
        `Updated stock for product ${productId} in bin ${binNumber}: +${quantity}`
      );
    } else {
      // Create new stock record
      stockRecord = new stockModel({
        productId,
        binNumber,
        qty: quantity,
        createdBy: userId,
        updatedBy: userId,
      });

      await stockRecord.save({ session });

      logger.info(
        `Created new stock record for product ${productId} in bin ${binNumber}: ${quantity}`
      );
    }
  }
}

