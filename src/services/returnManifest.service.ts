import { v4 as uuidv4 } from "uuid";
import mongoose from "mongoose";
import ReturnManifest, {
  ReturnManifestStatus,
  IReturnManifest,
} from "../models/returnManifest.model";
import Order from "../models/orders.model";
import { logger } from "../winston";
import stockModel from "../models/stock.model";
import { getNextSequence } from "../utils/sequence.helper";

export class ReturnManifestService {
  /**
   * Create a new return manifest
   */
  async createReturnManifest(data: {
    pickupPerson: string;
    pickupPersonNumber: string;
    shippingCompany: string;
    userId: string;
  }): Promise<IReturnManifest> {
    try {
      // Generate a unique manifest ID
      const manifestId = await getNextSequence("returnManifest", "RET");

      // Create the return manifest
      const returnManifest = new ReturnManifest({
        manifestId,
        pickupPerson: data.pickupPerson,
        pickupPersonNumber: data.pickupPersonNumber,
        shippingCompany: data.shippingCompany,
        createdTime: new Date(),
        status: ReturnManifestStatus.OPEN,
        createdBy: data.userId,
        updatedBy: data.userId,
        orders: [],
      });

      await returnManifest.save();
      logger.info(`Created new return manifest with ID: ${manifestId}`);

      return returnManifest;
    } catch (error) {
      logger.error("Error creating return manifest:", error);
      throw error;
    }
  }

  /**
   * Get all return manifests with pagination
   */
  async getReturnManifests(
    page: number,
    limit: number,
    search?: string,
    status?: string
  ) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { manifestId: { $regex: search, $options: "i" } },
          { pickupPerson: { $regex: search, $options: "i" } },
          { shippingCompany: { $regex: search, $options: "i" } },
        ];
      }

      if (status) {
        query.status = status;
      }

      const skip = (page - 1) * limit;
      const [manifests, total] = await Promise.all([
        ReturnManifest.find(query)
          .sort({ createdTime: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        ReturnManifest.countDocuments(query),
      ]);

      // Format the response to match the required structure
      const formattedManifests = manifests.map((manifest) => ({
        manifestId: manifest.manifestId,
        date: manifest.createdTime,
        returnCount: manifest.orderCount || manifest.orders?.length || 0,
        receivedBy: manifest.receivedBy || "N/A",
        courierCompany: manifest.shippingCompany,
        deliveryPerson: manifest.pickupPerson,
        status: manifest.status,
        qty:
          manifest.orders?.reduce((sum, order) => {
            return (
              sum +
              (order.products?.reduce(
                (total, product) => total + product.quantity,
                0
              ) || 0)
            );
          }, 0) || 0,
        completedTime: manifest.completedTime,
      }));

      return {
        data: formattedManifests,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching return manifests:", error);
      throw error;
    }
  }

  /**
   * Get a return manifest by ID
   */
  async getReturnManifestById(
    manifestId: string
  ): Promise<IReturnManifest | null> {
    try {
      const returnManifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).lean();

      return returnManifest;
    } catch (error) {
      logger.error(
        `Error fetching return manifest with ID ${manifestId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Scan an order and optionally add it to a return manifest
   */
  async scanOrderForManifest(
    manifestId: string,
    orderId: string,
    userId: string,
    attachOrder: boolean = false
  ): Promise<{ manifest: IReturnManifest; order: any }> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(
          `Return manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Check if the order is already in the manifest
      const existingOrder = manifest.orders.find((o) => o.orderId === orderId);
      if (existingOrder) {
        throw new Error(`Order ${orderId} is already in the return manifest`);
      }

      // Find the order
      const order = await Order.findOne({ orderId, isDeleted: false }).session(
        session
      );
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      if (order.orderStatus === "Returned") {
        throw new Error(`Order ${orderId} has already been returned`);
      }

      // Only attach order to manifest if explicitly requested
      if (attachOrder) {
        logger.info("Order products size:", order.products.length);

        manifest.orders.push({
          orderId: order.orderId,
          products: order.products.map((p) => ({
            productId: p.id,
            sku: p.sku || "Unknown SKU",
            quantity: p.qty || 0,
            inventoryType: "GOOD",
          })),
          addedAt: new Date(),
          addedBy: userId,
          isProcessed: false,
        } as any); // Use type assertion for now

        manifest.updatedBy = userId;
        await manifest.save({ session });

        logger.info(`Added order ${orderId} to return manifest ${manifestId}`);
      }

      // Fetch complete order details with product information
      const orderDetails = await Order.findOne({ orderId })
        .populate({
          path: "products.id",
          model: "Product",
        })
        .lean();

      // Normalize the product structure to ensure consistency
      if (orderDetails && orderDetails.products) {
        orderDetails.products = orderDetails.products.map((p: any) => ({
          _id: p._id || p.id,
          id: p._id || p.id,
          productId: p._id || p.id,
          sku: p.sku || "Unknown SKU",
          qty: p.qty || 0,
          quantity: p.qty || 0, // Include both qty and quantity
          variants: p.variants || [],
          price: p.price || 0,
          size: p.size || null,
          color: p.color || null,
        }));
      }

      await session.commitTransaction();

      if (!attachOrder) {
        logger.info(
          `Scanned order ${orderId} without attaching to manifest ${manifestId}`
        );
      }

      return { manifest, order: orderDetails };
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error scanning order for manifest:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Add an order to a return manifest
   */
  async addOrderToManifest(
    manifestId: string,
    orderId: string,
    userId: string
  ): Promise<IReturnManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(
          `Return manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Check if the order is already in the manifest
      const existingOrder = manifest.orders.find((o) => o.orderId === orderId);
      if (existingOrder) {
        throw new Error(`Order ${orderId} is already in the return manifest`);
      }

      // Find the order
      const order = await Order.findOne({ orderId, isDeleted: false }).session(
        session
      );
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      if (order.orderStatus === "Returned") {
        throw new Error(`Order ${orderId} has already been returned`);
      }

      // Add the order to the manifest with empty products array (will be filled later)

      logger.info("Order Products:", { order: order.products });

      await ReturnManifest.updateOne(
        { _id: manifest._id },
        {
          $push: {
            orders: {
              orderId: order.orderId,
              products: order.products.map((p) => ({
                productId: p.id,
                sku: p.sku || "Unknown SKU",
                quantity: p.qty || 0,
                productName: p.sku || "Unknown Product",
              })),
              addedAt: new Date(),
              addedBy: userId,
              isProcessed: false,
            },
          },
          $set: { updatedBy: userId },
        }
      );

      // Refetch the updated manifest
      const updatedManifest = await ReturnManifest.findById(manifest._id);
      if (!updatedManifest) {
        throw new Error(
          `Updated return manifest with ID ${manifest._id} not found`
        );
      }
      return updatedManifest;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error adding order to manifest:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Remove an order from a return manifest
   */
  async removeOrderFromManifest(
    manifestId: string,
    orderId: string,
    userId: string
  ): Promise<IReturnManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(
          `Return manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Check if the order is in the manifest
      const orderIndex = manifest.orders.findIndex(
        (o) => o.orderId === orderId
      );
      if (orderIndex === -1) {
        throw new Error(`Order ${orderId} is not in the return manifest`);
      }

      // Check if the order has been processed
      if (manifest.orders[orderIndex].isProcessed) {
        throw new Error(
          `Cannot remove order ${orderId} as it has already been processed. Unprocess it first.`
        );
      }

      // Remove the order from the manifest
      manifest.orders.splice(orderIndex, 1);
      manifest.updatedBy = userId;
      await manifest.save({ session });

      await session.commitTransaction();

      logger.info(
        `Removed order ${orderId} from return manifest ${manifestId}`
      );

      return manifest;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error removing order from manifest:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Reset the processed status of an order in a manifest
   */
  async resetOrderProcessedStatus(
    manifestId: string,
    orderId: string,
    userId: string
  ): Promise<IReturnManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(
          `Return manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Find the order in the manifest
      const orderIndex = manifest.orders.findIndex(
        (o) => o.orderId === orderId
      );
      if (orderIndex === -1) {
        throw new Error(
          `Order ${orderId} not found in return manifest ${manifestId}`
        );
      }

      // Reset the processed status
      manifest.orders[orderIndex].isProcessed = false;
      manifest.orders[orderIndex].products = [];
      manifest.updatedBy = userId;

      await manifest.save({ session });

      await session.commitTransaction();

      logger.info(
        `Reset processed status for order ${orderId} in return manifest ${manifestId}`
      );

      return manifest;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error resetting order processed status:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Complete a return manifest
   */
  async completeReturnManifest(
    manifestId: string,
    userId: string
  ): Promise<IReturnManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      logger.info("Manifest;", { manifest: manifest });

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(`Return manifest ${manifestId} is already completed`);
      }

      const orderDataMap: Record<string, any> = {};
      manifest.orders.forEach((order) => {
        orderDataMap[order.orderId] = {
          products: [...order.products], // Create a deep copy of products array
          isProcessed: order.isProcessed,
          addedAt: order.addedAt,
          addedBy: order.addedBy,
        };
      });

      logger.info("Order Data Map:", orderDataMap);

      // Update order statuses to "Returned"
      for (const order of manifest.orders) {
        logger.info(`Updating order ${order.orderId} status to Returned`);

        const updateResult = await Order.findOneAndUpdate(
          { orderId: order.orderId },
          {
            $set: {
              orderStatus: "Returned",
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { session, new: true }
        );

        if (!updateResult) {
          throw new Error(`Failed to update status for order ${order.orderId}`);
        }

        logger.info(
          `Successfully updated order ${order.orderId} status to Returned`
        );
      }

      // Complete the manifest
      manifest.status = ReturnManifestStatus.COMPLETED;
      manifest.completedTime = new Date();
      manifest.receivedBy = userId;
      manifest.updatedBy = userId;

      manifest.orders.forEach((order) => {
        if (orderDataMap[order.orderId]) {
          order.products = orderDataMap[order.orderId].products;
        }
      });

      logger.info("Manifest Orders after processing:", manifest.orders);

      logger.info("Manifest Orders:", manifest.orders);

      await manifest.save({ session });

      await session.commitTransaction();

      logger.info(`Completed return manifest ${manifestId}`);

      return manifest;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error completing return manifest:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Process inventory updates for returned items
   */
  private async processInventoryUpdates(
    manifest: IReturnManifest,
    userId: string,
    session: mongoose.ClientSession
  ): Promise<void> {
    // Default bin for returned items - this should be configured based on your system
    const goodInventoryBin = "RETURN-GOOD";
    const badInventoryBin = "RETURN-BAD";

    for (const order of manifest.orders) {
      for (const product of order.products) {
        // Determine which bin to use based on inventory type
        const binNumber =
          product.inventoryType === "Good_Inventory"
            ? goodInventoryBin
            : badInventoryBin;

        // Check if stock record already exists for this product in this bin
        let stockRecord = await stockModel
          .findOne({
            productId: product.productId,
            binNumber: binNumber,
            isDeleted: false,
          })
          .session(session);

        if (stockRecord) {
          // Update existing stock record
          await stockModel
            .updateOne(
              { _id: stockRecord._id },
              {
                $inc: { qty: product.quantity },
                $set: { updatedBy: userId },
              }
            )
            .session(session);

          logger.info(
            `Updated stock for product ${product.productId} in bin ${binNumber}: +${product.quantity}`
          );
        } else {
          // Create new stock record
          stockRecord = new stockModel({
            productId: product.productId,
            binNumber: binNumber,
            qty: product.quantity,
            createdBy: userId,
            updatedBy: userId,
          });

          await stockRecord.save({ session });

          logger.info(
            `Created new stock record for product ${product.productId} in bin ${binNumber}: ${product.quantity}`
          );
        }
      }
    }
  }

  /**
   * Delete a return manifest (soft delete)
   */
  async deleteReturnManifest(
    manifestId: string,
    userId: string
  ): Promise<IReturnManifest | null> {
    try {
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      });

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(`Completed return manifests cannot be deleted`);
      }

      manifest.isDeleted = true;
      manifest.updatedBy = userId;
      await manifest.save();

      logger.info(`Deleted return manifest ${manifestId}`);

      return manifest;
    } catch (error) {
      logger.error(`Error deleting return manifest:`, error);
      throw error;
    }
  }

  /**
   * Update products for an order in a return manifest
   */
  async updateOrderProducts(
    manifestId: string,
    orderId: string,
    products: Array<{
      productId: string;
      quantity: number;
      inventoryType: "Good_Inventory" | "Bad_Inventory";
    }>,
    userId: string
  ): Promise<IReturnManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const manifest = await ReturnManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Return manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReturnManifestStatus.COMPLETED) {
        throw new Error(
          `Return manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      const orderIndex = manifest.orders.findIndex(
        (o) => o.orderId === orderId
      );
      if (orderIndex === -1) {
        throw new Error(
          `Order ${orderId} not found in return manifest ${manifestId}`
        );
      }

      const originalOrder = await Order.findOne({ orderId }).session(session);
      if (!originalOrder) {
        throw new Error(`Original order ${orderId} not found`);
      }

      manifest.orders[orderIndex].products = products.map((product) => {
        const originalProduct = originalOrder.products.find(
          (p) =>
            p.id.toString() === product.productId ||
            p.id?.toString() === product.productId
        );

        return {
          productId: product.productId,
          sku: originalProduct?.sku || "Unknown SKU",
          quantity: product.quantity,
          inventoryType: product.inventoryType,
        };
      });

      manifest.orders[orderIndex].isProcessed = true;
      manifest.updatedBy = userId;

      await manifest.save({ session });
      await session.commitTransaction();

      logger.info(
        `Updated products for order ${orderId} in return manifest ${manifestId}`
      );

      return manifest;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error updating order products:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }
}
