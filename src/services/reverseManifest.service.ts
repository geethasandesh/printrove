import mongoose from "mongoose";
import ReverseManifest, {
  ReverseManifestStatus,
  IReverseManifest,
} from "../models/reverseManifest.model";
import Order from "../models/orders.model";
import { logger } from "../winston";
import { getNextSequence } from "../utils/sequence.helper"; // Add this import

export class ReverseManifestService {
  /**
   * Create a new reverse manifest
   */
  async createReverseManifest(data: {
    pickupPerson: string;
    pickupPersonNumber: string;
    shippingCompany: string;
    userId: string;
  }): Promise<IReverseManifest> {
    try {
      // Generate a unique manifest ID using sequence
      const manifestId = await getNextSequence("reverseManifest", "REV");

      // Create the reverse manifest
      const reverseManifest = new ReverseManifest({
        manifestId,
        pickupPerson: data.pickupPerson,
        pickupPersonNumber: data.pickupPersonNumber,
        shippingCompany: data.shippingCompany,
        createdTime: new Date(),
        status: ReverseManifestStatus.OPEN,
        createdBy: data.userId,
        updatedBy: data.userId,
        orders: [],
      });

      await reverseManifest.save();
      logger.info(`Created new reverse manifest with ID: ${manifestId}`);

      return reverseManifest;
    } catch (error) {
      logger.error("Error creating reverse manifest:", error);
      throw error;
    }
  }

  /**
   * Get all reverse manifests with pagination
   */
  async getReverseManifests(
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
        ReverseManifest.find(query)
          .sort({ createdTime: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        ReverseManifest.countDocuments(query),
      ]);

      // Format the response to match the required structure
      const formattedManifests = manifests.map((manifest) => ({
        manifestId: manifest.manifestId,
        date: manifest.createdTime,
        reverseCount: manifest.orderCount || manifest.orders?.length || 0,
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
      logger.error("Error fetching reverse manifests:", error);
      throw error;
    }
  }

  /**
   * Get a reverse manifest by ID
   */
  async getReverseManifestById(
    manifestId: string
  ): Promise<IReverseManifest | null> {
    try {
      const reverseManifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).lean();

      return reverseManifest;
    } catch (error) {
      logger.error(
        `Error fetching reverse manifest with ID ${manifestId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Scan an order and optionally add it to a reverse manifest
   */
  async scanOrderForManifest(
    manifestId: string,
    orderId: string,
    userId: string,
    attachOrder: boolean = false
  ): Promise<{ manifest: IReverseManifest; order: any }> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(
          `Reverse manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Check if the order is already in the manifest
      const existingOrder = manifest.orders.find((o) => o.orderId === orderId);
      if (existingOrder) {
        throw new Error(`Order ${orderId} is already in the reverse manifest`);
      }

      // Find the order
      const order = await Order.findOne({ orderId, isDeleted: false }).session(
        session
      );
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      // Only attach order to manifest if explicitly requested
      if (attachOrder) {
        logger.info("Order products size:", order.products.length);

        // Add the order with product details
        manifest.orders.push({
          orderId: order.orderId,
          products: order.products.map((p) => ({
            productId: p.id,
            sku: p.sku || "Unknown SKU",
            quantity: p.qty || 0,
            inventoryType: "Good_Inventory",
          })),
          addedAt: new Date(),
          addedBy: userId,
          isProcessed: false,
        } as any);

        manifest.updatedBy = userId;
        await manifest.save({ session });

        logger.info(`Added order ${orderId} to reverse manifest ${manifestId}`);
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
          size: p.size || "",
          color: p.color || "",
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
   * Add an order to a reverse manifest
   */
  async addOrderToManifest(
    manifestId: string,
    orderId: string,
    userId: string
  ): Promise<IReverseManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(
          `Reverse manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Check if the order is already in the manifest
      const existingOrder = manifest.orders.find((o) => o.orderId === orderId);
      if (existingOrder) {
        throw new Error(`Order ${orderId} is already in the reverse manifest`);
      }

      // Find the order
      const order = await Order.findOne({ orderId, isDeleted: false }).session(
        session
      );
      if (!order) {
        throw new Error(`Order with ID ${orderId} not found`);
      }

      logger.info("Order Products:", { products: order.products });

      // Add the order to the manifest with product data
      const orderProducts = order.products.map((p) => ({
        productId: p.id.toString(),
        sku: p.sku || "Unknown SKU",
        quantity: p.qty || 0,
        inventoryType: "Good_Inventory",
      }));

      await ReverseManifest.updateOne(
        { _id: manifest._id },
        {
          $push: {
            orders: {
              orderId: order.orderId,
              products: orderProducts,
              addedAt: new Date(),
              addedBy: userId,
              isProcessed: false,
            },
          },
          $set: { updatedBy: userId },
        }
      ).session(session);

      // Refetch the updated manifest
      const updatedManifest = await ReverseManifest.findById(
        manifest._id
      ).session(session);
      if (!updatedManifest) {
        throw new Error(
          `Updated reverse manifest with ID ${manifest._id} not found`
        );
      }

      await session.commitTransaction();

      logger.info(
        `Added order ${orderId} with ${orderProducts.length} products to reverse manifest ${manifestId}`
      );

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
   * Remove an order from a reverse manifest
   */
  async removeOrderFromManifest(
    manifestId: string,
    orderId: string,
    userId: string
  ): Promise<IReverseManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(
          `Reverse manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Check if the order is in the manifest
      const orderIndex = manifest.orders.findIndex(
        (o) => o.orderId === orderId
      );
      if (orderIndex === -1) {
        throw new Error(`Order ${orderId} is not in the reverse manifest`);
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
        `Removed order ${orderId} from reverse manifest ${manifestId}`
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
   * Update products for an order in a reverse manifest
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
  ): Promise<IReverseManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(
          `Reverse manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      const orderIndex = manifest.orders.findIndex(
        (o) => o.orderId === orderId
      );
      if (orderIndex === -1) {
        throw new Error(
          `Order ${orderId} not found in reverse manifest ${manifestId}`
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
        `Updated products for order ${orderId} in reverse manifest ${manifestId}`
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

  /**
   * Complete a reverse manifest
   */
  async completeReverseManifest(
    manifestId: string,
    userId: string
  ): Promise<IReverseManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(`Reverse manifest ${manifestId} is already completed`);
      }

      // Check that all orders have been processed
      const unprocessedOrders = manifest.orders.filter((o) => !o.isProcessed);
      if (unprocessedOrders.length > 0) {
        throw new Error(
          `Cannot complete reverse manifest: ${unprocessedOrders.length} orders have not been processed`
        );
      }

      // Store order data to preserve it through updates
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

      // Update order statuses to "Reversed"
      for (const order of manifest.orders) {
        logger.info(`Updating order ${order.orderId} status to Reversed`);

        const updateResult = await Order.findOneAndUpdate(
          { orderId: order.orderId },
          {
            $set: {
              orderStatus: "Reversed",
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
          `Successfully updated order ${order.orderId} status to Reversed`
        );
      }

      // Complete the manifest
      manifest.status = ReverseManifestStatus.COMPLETED;
      manifest.completedTime = new Date();
      manifest.receivedBy = userId;
      manifest.updatedBy = userId;

      // Restore the product data from our map
      manifest.orders.forEach((order) => {
        if (orderDataMap[order.orderId]) {
          order.products = orderDataMap[order.orderId].products;
        }
      });

      logger.info("Manifest Orders after processing:", manifest.orders);

      await manifest.save({ session });
      await session.commitTransaction();

      logger.info(`Completed reverse manifest ${manifestId}`);

      return manifest;
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error completing reverse manifest:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Delete a reverse manifest (soft delete)
   */
  async deleteReverseManifest(
    manifestId: string,
    userId: string
  ): Promise<IReverseManifest | null> {
    try {
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      });

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(`Completed reverse manifests cannot be deleted`);
      }

      manifest.isDeleted = true;
      manifest.updatedBy = userId;
      await manifest.save();

      logger.info(`Deleted reverse manifest ${manifestId}`);

      return manifest;
    } catch (error) {
      logger.error(`Error deleting reverse manifest:`, error);
      throw error;
    }
  }

  /**
   * Reset the processed status of an order in a manifest
   */
  async resetOrderProcessedStatus(
    manifestId: string,
    orderId: string,
    userId: string
  ): Promise<IReverseManifest> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find the manifest
      const manifest = await ReverseManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Reverse manifest with ID ${manifestId} not found`);
      }

      if (manifest.status === ReverseManifestStatus.COMPLETED) {
        throw new Error(
          `Reverse manifest ${manifestId} is already completed and cannot be modified`
        );
      }

      // Find the order in the manifest
      const orderIndex = manifest.orders.findIndex(
        (o) => o.orderId === orderId
      );
      if (orderIndex === -1) {
        throw new Error(
          `Order ${orderId} not found in reverse manifest ${manifestId}`
        );
      }

      // Reset the processed status but don't clear products
      manifest.orders[orderIndex].isProcessed = false;
      // Don't reset products: manifest.orders[orderIndex].products = [];
      manifest.updatedBy = userId;

      await manifest.save({ session });
      await session.commitTransaction();

      logger.info(
        `Reset processed status for order ${orderId} in reverse manifest ${manifestId}`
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
}
