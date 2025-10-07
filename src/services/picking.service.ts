import mongoose from "mongoose";
import Picking, { IPicking, PickingStatus } from "../models/picking.model";
import PickingAction, { IPickingAction } from "../models/pickingAction.model";
import Batch from "../models/batch.model";
import Order from "../models/orders.model";
import Product from "../models/product.model";
import { logger } from "../winston";
import stockModel from "../models/stock.model";
import Planning from "../models/planning.model";
import PickingAudit from "../models/pickingAudit.model";
import Surplus from "../models/surplus.model";
import { AuditHistoryService } from "./audit-history.service";

export class PickingService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  /**
   * Create a picking record for a batch
   * @param batchId Batch ID
   * @param userId User ID
   * @param session Optional Mongoose session for transactions
   * @returns Created picking
   */
  async createPickingForBatch(
    batchId: string,
    userId: string = "system",
    session?: mongoose.ClientSession
  ): Promise<IPicking> {
    // Determine if we need to manage the session internally
    const useInternalSession = !session;
    let internalSession: mongoose.ClientSession | null = null;

    if (useInternalSession) {
      internalSession = await mongoose.startSession();
      internalSession.startTransaction();
      session = internalSession;
    }

    try {
      // Check if picking already exists for this batch
      const existingPicking = await Picking.findOne({
        batchId,
        isDeleted: false,
      }).session(session ?? null);

      if (existingPicking) {
        throw new Error(`Picking already exists for batch ${batchId}`);
      }

      // Validate batch eligibility
      const batch = await Batch.findById(batchId).session(session ?? null);
      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      if (!batch.isEligibleForPicking) {
        throw new Error(`Batch with ID ${batchId} is not eligible for picking`);
      }

      // Format batch name
      const fromDate = batch.fromDate.toISOString().split("T")[0];
      const toDate = batch.toDate.toISOString().split("T")[0];
      const batchName = `${batch.batchNumber}-${fromDate}-${toDate}`;

      // Get all orders for this batch
      // build safe list of ObjectIds (filter out '', null, undefined, invalid ids)
      const orderObjectIds = (batch.orderIds || [])
        .map((o) => o.id)
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

      const orders = await Order.find({
        _id: { $in: orderObjectIds },
        isDeleted: false,
      }).session(session ?? null);

      if (orders.length === 0) {
        throw new Error(`No valid orders found for batch ${batchId}`);
      }

      // Extract all product SKUs to fetch their details
      const productSkus = new Set<string>();
      orders.forEach((order) => {
        order.products.forEach((product) => {
          if (product.sku) {
            productSkus.add(product.sku);
            logger.info(`Found product SKU: ${product.sku}`);
          }
        });
      });

      // Fetch all products first - similar to batch service approach
      const products = await Product.find({
        [`variantConfigurations`]: { $exists: true },
        isDeleted: false,
      }).session(session ?? null);

      logger.info("SKUs found in orders:", {
        productSkus: Array.from(productSkus),
      });

      // Filter products that have matching SKUs in their variantConfigurations
      const filteredProducts = products.filter((product) => {
        // Check if variantConfigurations exists
        const productObj = product.toObject();
        if (
          !productObj.variantConfigurations &&
          !product.variantConfigurations
        ) {
          return false;
        }

        // Check each variant configuration for matching SKUs
        if (product.variantConfigurations instanceof Map) {
          // Handle Mongoose Map
          for (const [
            variantKey,
            variantConfig,
          ] of product.variantConfigurations) {
            if (
              variantConfig?.inventory?.sku &&
              productSkus.has(variantConfig.inventory.sku)
            ) {
              return true;
            }
          }
          return false;
        } else {
          // Handle plain object
          return Object.entries(productObj.variantConfigurations || {}).some(
            ([variantKey, variantConfig]) => {
              // Check if inventory exists and has a SKU that matches
              return (
                variantConfig?.inventory?.sku &&
                productSkus.has(variantConfig.inventory.sku)
              );
            }
          );
        }
      });

      // Create a map for easy product lookup by SKU
      const productMap = new Map();
      filteredProducts.forEach((product) => {
        if (product.variantConfigurations instanceof Map) {
          // Handle Mongoose Map
          for (const [
            variantKey,
            variantConfig,
          ] of product.variantConfigurations) {
            if (variantConfig?.inventory?.sku) {
              productMap.set(variantConfig.inventory.sku, {
                product,
                variantConfig,
              });
            }
          }
        } else {
          // Handle plain object
          const productObj = product.toObject();
          if (productObj.variantConfigurations) {
            Object.entries(productObj.variantConfigurations).forEach(
              ([variantKey, variantConfig]) => {
                if (variantConfig?.inventory?.sku) {
                  productMap.set(variantConfig.inventory.sku, {
                    product,
                    variantConfig,
                  });
                }
              }
            );
          }
        }
      });

      // Group and aggregate products by SKU and variant
      const productVariantMap = new Map<
        string,
        {
          productId: string;
          productName: string;
          variant: string;
          qty: number;
          sku: string;
        }
      >();

      let totalToPick = 0;

      for (const order of orders) {
        for (const product of order.products) {
          const sku = product.sku;
          if (!sku) {
            logger.warn(`Product in order missing SKU when creating picking`);
            continue;
          }

          const productInfo = productMap.get(sku);
          if (!productInfo) {
            logger.warn(
              `Product with SKU ${sku} not found when creating picking`
            );
            continue;
          }

          const { product: productObj, variantConfig } = productInfo;

          // Create a variant string from the variant values
          const variantStr = product.variants
            ? product.variants.join(" - ")
            : "Default";

          // Use actual product ID from the found product, not the ID from the order
          const productId = productObj._id.toString();
          const key = `${productId}-${[product.sku]}`;

          logger.info("Product Id and Key for picking", { productId, key });

          if (productVariantMap.has(key)) {
            // Update existing entry
            const entry = productVariantMap.get(key)!;
            entry.qty += product.qty;
          } else {
            // Create new entry
            productVariantMap.set(key, {
              productId: product?.id,
              productName: productObj.title || "Unknown Product",
              variant: variantStr,
              qty: product.qty,
              sku: product?.sku || "",
            });
          }

          totalToPick += product.qty;
        }
      }

      logger.info("Product Variant Map values", {
        productVariantMap: productVariantMap,
      });

      // Create the picking document
      const picking = new Picking({
        batchId: batch._id,
        batchName,
        date: new Date(),
        toPick: totalToPick,
        productsToPick: Array.from(productVariantMap.values()),
        createdBy: userId,
        updatedBy: userId,
      });

      // Save the picking document
      await picking.save({ session });

      // Create audit entry for picking creation
      await this.auditService.logAudit({
        entityType: "picking",
        entityId: picking.id.toString(),
        action: "created",
        changedBy: userId,
        newValue: picking.toObject(),
        message: `Picking created for batch ${batchName} with ${picking.productsToPick.length} products to pick`,
        session,
      });

      // Commit transaction only if we started it internally
      if (useInternalSession && internalSession) {
        await internalSession.commitTransaction();
      }

      return picking;
    } catch (error) {
      // Abort transaction only if we started it internally
      if (useInternalSession && internalSession) {
        await internalSession.abortTransaction();
      }
      logger.error("Error creating picking for batch:", error);
      throw error;
    } finally {
      // End session only if we started it internally
      if (useInternalSession && internalSession) {
        internalSession.endSession();
      }
    }
  }

  /**
   * Update a picking record
   * @param id Picking ID
   * @param pickingData Updated picking data
   * @param userId User ID
   * @returns Updated picking
   */
  async updatePicking(
    id: string,
    pickingData: Partial<IPicking>,
    userId: string = "system"
  ): Promise<IPicking | null> {
    try {
      // Disallow updating certain fields
      const { batchId, batchName, date, createdBy, createdAt, ...updateData } =
        pickingData;

      const currentPicking = await Picking.findById(id).lean();
      if (!currentPicking) {
        throw new Error(`Picking with ID ${id} not found`);
      }

      const updatedPicking = await Picking.findByIdAndUpdate(
        id,
        {
          $set: {
            ...updateData,
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Create audit entry for picking update
      if (updatedPicking) {
        await this.auditService.logAudit({
          entityType: "picking",
          entityId: id,
          action: "updated",
          changedBy: userId,
          oldValue: currentPicking,
          newValue: updatedPicking.toObject(),
          message: `Picking ${id} updated`,
        });
      }

      return updatedPicking;
    } catch (error) {
      logger.error("Error updating picking:", error);
      throw error;
    }
  }

  /**
   * Delete a picking record (soft delete)
   * @param id Picking ID
   * @param userId User ID
   * @returns Deleted picking
   */
  async deletePicking(
    id: string,
    userId: string = "system"
  ): Promise<IPicking | null> {
    try {
      const currentPicking = await Picking.findById(id).lean();
      if (!currentPicking) {
        throw new Error(`Picking with ID ${id} not found`);
      }

      const updatedPicking = await Picking.findByIdAndUpdate(
        id,
        {
          $set: {
            isDeleted: true,
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Create audit entry for picking deletion
      if (updatedPicking) {
        await this.auditService.logAudit({
          entityType: "picking",
          entityId: id,
          action: "deleted",
          changedBy: userId,
          oldValue: currentPicking,
          message: `Picking ${id} marked as deleted`,
        });
      }

      return updatedPicking;
    } catch (error) {
      logger.error("Error deleting picking:", error);
      throw error;
    }
  }

  /**
   * Get all picking records
   * @param page Page number
   * @param limit Items per page
   * @param search Search term
   * @returns Picking records with pagination
   */
  async getPickings(page: number, limit: number, search?: string) {
    try {
      const query: any = {
        isDeleted: false,
        status: PickingStatus.PENDING,
      };

      if (search) {
        query.$or = [{ batchName: { $regex: search, $options: "i" } }];
      }

      const skip = (page - 1) * limit;
      const [pickings, total] = await Promise.all([
        Picking.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Picking.countDocuments(query),
      ]);

      return {
        data: pickings,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching pickings:", error);
      throw error;
    }
  }

  /**
   * Get a picking record by ID with detailed information
   * @param id Picking ID
   * @returns Enhanced picking record with line items, completion status, and audit trail
   */
  async getPickingById(id: string): Promise<any> {
    try {
      logger.info("Fetching picking by ID:", id);

      // Get the base picking document
      const picking = await Picking.findById(id).lean();
      if (!picking) {
        return null;
      }

      // Get all picking actions for this picking
      const pickingActions = await PickingAction.find({ pickingId: id }).lean();

      // Create a map to track picked quantities by product
      const productPickedQuantities = new Map<string, number>();

      // Map to track bins picked from for each product
      const productBinActions = new Map<string, Array<any>>();

      // Process picking actions to build our data structure
      pickingActions.forEach((action) => {
        const productKey = `${action.productId}-${action.variant}`;

        // Update picked quantity
        productPickedQuantities.set(
          productKey,
          (productPickedQuantities.get(productKey) || 0) + action.pickedQty
        );

        // Add to bin actions
        if (!productBinActions.has(productKey)) {
          productBinActions.set(productKey, []);
        }

        productBinActions.get(productKey)?.push({
          binId: action.binPickedFrom,
          pickedQty: action.pickedQty,
          pickedBy: action.pickedBy,
          timestamp: action.pickedAt,
        });
      });

      // Build line items array with required structure
      const lineItems = picking.productsToPick.map((product) => {
        const productKey = `${product.productId}-${product.variant}`;
        const pickedQty = productPickedQuantities.get(productKey) || 0;
        const binsPickedFrom = productBinActions.get(productKey) || [];

        return {
          productId: product.productId,
          variantId: product.variant, // Using variant as variantId
          sku: product.sku || "",
          productName: product.productName || "",
          requiredQty: product.qty,
          pickedQty: pickedQty,
          pendingQty: Math.max(0, product.qty - pickedQty),
          binsPickedFrom: binsPickedFrom,
        };
      });

      // Check if picking is complete based on status rather than calculating
      const isPickingCompleted = picking.status === PickingStatus.COMPLETED;

      // Get audit trail if available
      const auditRecords = await PickingAudit.find({ pickingId: id })
        .sort({ timestamp: 1 })
        .lean();

      // Format audit trail with enriched data for partial picks
      const auditTrail = await Promise.all(
        auditRecords.map(async (record) => {
          const baseAudit = {
            action: record.eventType,
            performedBy: record.userId,
            timestamp: record.timestamp,
            notes: record.description,
          };

          // Enrich metadata for PICKING_PARTIAL events
          if (
            record.eventType === "PICKING_PARTIAL" &&
            record.metadata?.removedOrders
          ) {
            // Get order details for the removed orders
            const removedOrderIds = record.metadata.removedOrders;
            const removedOrders = await Order.find(
              { _id: { $in: removedOrderIds } },
              { _id: 1, orderId: 1 }
            ).lean();

            // Map order details to the required format
            const enrichedRemovedOrders = removedOrders.map((order) => ({
              orderId: order._id.toString(),
              orderCode: order.orderId,
              reason: "Insufficient stock to complete full order",
            }));

            return {
              ...baseAudit,
              metadata: {
                ...record.metadata,
                removedOrders: enrichedRemovedOrders,
              },
            };
          }

          // For other audit types, just return the base audit data
          return {
            ...baseAudit,
            metadata: record.metadata,
          };
        })
      );

      // Return the enhanced picking object
      return {
        ...picking,
        isPickingCompleted,
        lineItems,
        auditTrail: auditTrail.length > 0 ? auditTrail : undefined,
      };
    } catch (error) {
      logger.error("Error fetching picking by id:", error);
      throw error;
    }
  }

  /**
   * Mark a product as picked from a specific bin
   * @param pickingId Picking ID
   * @param productId Product ID
   * @param variant Product variant
   * @param pickedQty Quantity picked
   * @param binNumber Bin number picked from
   * @param userId User who performed the picking
   * @returns Created picking action
   */
  async markProductAsPicked(
    pickingId: string,
    productId: string,
    variant: string,
    pickedQty: number,
    binNumber: string,
    userId: string
  ): Promise<IPickingAction> {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate picking exists
      logger.info(`Validating picking with ID: ${pickingId}`);
      const picking = await Picking.findById(pickingId).session(session);
      if (!picking) {
        throw new Error(`Picking with ID ${pickingId} not found`);
      }

      if (!picking) {
        throw new Error(`Picking with ID ${pickingId} not found`);
      }

      // Find the product in the picking's productsToPick array
      const productToPick = picking.productsToPick.find(
        (p) => p.productId === productId && p.variant === variant
      );

      if (!productToPick) {
        throw new Error(
          `Product ${productId} with variant "${variant}" not found in picking ${pickingId}`
        );
      }

      // Validate bin has sufficient stock - using Stock model instead of Bin model
      const stockEntry = await stockModel
        .findOne({
          productId,
          binNumber,
          isDeleted: false,
          qty: { $gte: pickedQty },
        })
        .session(session);

      if (!stockEntry) {
        throw new Error(
          `Bin ${binNumber} does not have sufficient stock for product ${productId} variant "${variant}"`
        );
      }

      // After validation, update stock quantity
      await stockModel
        .updateOne(
          { productId, binNumber, isDeleted: false },
          { $inc: { qty: -pickedQty } }
        )
        .session(session);

      // Calculate surplus quantity if any
      const requiredQty = productToPick.qty;
      const surplusQty = Math.max(0, pickedQty - requiredQty);

      // Create picking action record
      const pickingAction = new PickingAction({
        pickingId,
        productId,
        productName: productToPick.productName,
        variant,
        requiredQty,
        pickedQty,
        surplusQty,
        binPickedFrom: binNumber,
        pickedBy: userId,
        pickedAt: new Date(),
        sku: productToPick.sku || "", // Optional SKU field
      });

      await pickingAction.save({ session });

      // Create audit entry for product picking
      await this.auditService.logAudit({
        entityType: "picking",
        entityId: pickingId,
        action: "product_picked",
        changedBy: userId,
        newValue: {
          productId,
          variant,
          pickedQty,
          binNumber,
          surplusQty,
        },
        message: `Product ${productToPick.productName} (${variant}) picked from bin ${binNumber}`,
        session,
      });

      // Get total picked for this product
      const allActions = await PickingAction.find({
        pickingId,
        productId,
        variant,
      }).session(session);

      const totalPicked =
        allActions.reduce((sum, action) => sum + action.pickedQty, 0) +
        pickedQty;
      const isFullyPicked = totalPicked >= requiredQty;

      // Check if all products are fully picked to mark the picking as completed
      const allProductsStatus = await Promise.all(
        picking.productsToPick.map(async (product) => {
          if (product.productId === productId && product.variant === variant) {
            return isFullyPicked;
          }

          // For other products, check their status
          const otherProductActions = await PickingAction.find({
            pickingId,
            productId: product.productId,
            variant: product.variant,
          }).session(session);

          const otherTotalPicked = otherProductActions.reduce(
            (sum, action) => sum + action.pickedQty,
            0
          );
          return otherTotalPicked >= product.qty;
        })
      );

      // If all products are fully picked, mark the picking as completed
      if (allProductsStatus.every((status) => status === true)) {
        picking.status = PickingStatus.COMPLETED;
        await picking.save({ session });

        // Now also update the batch and planning records

        // 1. Get the related batch
        const batch = await Batch.findById(picking.batchId).session(session);
        if (!batch) {
          throw new Error(`Batch with ID ${picking.batchId} not found`);
        }

        // 2. Update batch status to "Picking Completed"
        await Batch.findByIdAndUpdate(
          batch._id,
          {
            $set: {
              batchStatus: "Picking Completed",
              updatedBy: userId,
            },
          },
          { session }
        );

        logger.info(`Updated batch ${batch._id} status to Picking Completed`);

        // 3. Update related planning records - changing status from "Picking" to "Printing"

        // Get all order IDs in the batch
        const orderRefs = (batch.orderIds || [])
          .map((orderRef) => orderRef.id)
          .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

        // Get the actual order ID strings from the Order model
        const orderDocuments = await Order.find(
          { _id: { $in: orderRefs }, isDeleted: false },
          { orderId: 1 }
        )
          .session(session)
          .lean();

        const orderIdStrings = orderDocuments.map((order) => order.orderId);

        // Update planning records from "Picking" to "Printing" as per the PLANNING_STATUSES enum
        const planningUpdateResult = await Planning.updateMany(
          {
            orderId: { $in: orderIdStrings },
            isDeleted: false,
          },
          {
            $set: {
              planningStatus: "Preview", // Next status in the workflow
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { session }
        );

        logger.info(
          `Updated ${planningUpdateResult.modifiedCount} planning records to Printing status`
        );
      }

      // Commit the transaction
      await session.commitTransaction();

      logger.info(
        `Product ${productId} variant "${variant}" marked as picked from bin ${binNumber}`,
        {
          pickingId,
          productId,
          variant,
          pickedQty,
          surplusQty,
          binNumber,
          userId,
        }
      );

      return pickingAction;
    } catch (error) {
      // Abort the transaction on error
      await session.abortTransaction();
      logger.error("Error marking product as picked:", error);
      throw error;
    } finally {
      // End the session
      session.endSession();
    }
  }

  /**
   * Mark multiple products as picked
   * @param pickingId Picking ID
   * @param items Array of products picked with their quantities and bins
   * @param userId User who performed the picking
   * @returns Array of created picking actions
   */
  async markMultipleProductsAsPicked(
    pickingId: string,
    items: Array<{
      productId: string;
      variant: string;
      pickedQty: number;
      binNumber: string;
    }>,
    userId: string
  ): Promise<IPickingAction[]> {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate picking exists
      const picking = await Picking.findOne({
        _id: pickingId,
        isDeleted: false,
      }).session(session);

      if (!picking) {
        throw new Error(`Picking with ID ${pickingId} not found`);
      }

      // Check if picking is already completed
      if (picking.status === PickingStatus.COMPLETED) {
        throw new Error(`Picking with ID ${pickingId} is already completed`);
      }

      // Check if all products are being picked
      const productMap = new Map();
      picking.productsToPick.forEach((product) => {
        const key = `${product.productId}-${product.variant}`;
        productMap.set(key, product.qty);
      });

      // Verify that all products are included in the items array
      for (const { productId, variant, pickedQty } of items) {
        const key = `${productId}-${variant}`;
        if (!productMap.has(key)) {
          throw new Error(
            `Product ${productId} with variant "${variant}" not found in picking ${pickingId}`
          );
        }
      }

      // Make sure every product in the picking is accounted for
      if (items.length !== picking.productsToPick.length) {
        throw new Error(
          `All products must be picked. Expected ${picking.productsToPick.length} products, but got ${items.length}`
        );
      }

      const pickingActions: IPickingAction[] = [];

      // Process each item in the array
      for (const item of items) {
        const { productId, variant, pickedQty, binNumber } = item;

        // Find the product in the picking's productsToPick array
        const productToPick = picking.productsToPick.find(
          (p) => p.productId === productId && p.variant === variant
        );

        if (!productToPick) {
          throw new Error(
            `Product ${productId} with variant "${variant}" not found in picking ${pickingId}`
          );
        }

        // Validate bin has sufficient stock - using Stock model instead of Bin model
        const stockEntry = await stockModel
          .findOne({
            productId,
            binNumber,
            isDeleted: false,
            qty: { $gte: pickedQty },
          })
          .session(session);

        if (!stockEntry) {
          throw new Error(
            `Bin ${binNumber} does not have sufficient stock for product ${productId} variant "${variant}"`
          );
        }

        // After validation, update stock quantity
        await stockModel
          .updateOne(
            { productId, binNumber, isDeleted: false },
            { $inc: { qty: -pickedQty } }
          )
          .session(session);

        // Calculate surplus quantity if any
        const requiredQty = productToPick.qty;
        const surplusQty = Math.max(0, pickedQty - requiredQty);

        // Create picking action record
        const pickingAction = new PickingAction({
          pickingId,
          productId,
          productName: productToPick.productName,
          variant,
          requiredQty,
          pickedQty,
          surplusQty,
          binPickedFrom: binNumber,
          pickedBy: userId,
          pickedAt: new Date(),
        });

        await pickingAction.save({ session });
        pickingActions.push(pickingAction);
      }

      // Update picking status to COMPLETED
      picking.status = PickingStatus.COMPLETED;
      picking.updatedBy = userId;
      await picking.save({ session });

      // Create audit entry for picking completion
      await this.auditService.logAudit({
        entityType: "picking",
        entityId: pickingId,
        action: "completed",
        changedBy: userId,
        newValue: { status: PickingStatus.COMPLETED },
        message: `Picking ${pickingId} completed successfully`,
        session,
      });

      // Commit the transaction
      await session.commitTransaction();

      logger.info(`Picking ${pickingId} has been completed successfully`, {
        pickingId,
        userId,
        itemCount: items.length,
      });

      return pickingActions;
    } catch (error) {
      // Abort the transaction on error
      await session.abortTransaction();
      logger.error("Error marking multiple products as picked:", error);
      throw error;
    } finally {
      // End the session
      session.endSession();
    }
  }

  /**
   * Check if a specific product in a picking has been fully picked
   * @param pickingId Picking ID
   * @param productId Product ID
   * @param variant Product variant
   * @returns Boolean indicating if the product is fully picked
   */
  async isProductPicked(
    pickingId: string,
    productId: string,
    variant: string
  ): Promise<boolean> {
    try {
      // Get the picking document
      const picking = await Picking.findOne({
        _id: pickingId,
        isDeleted: false,
      });

      if (!picking) {
        throw new Error(`Picking with ID ${pickingId} not found`);
      }

      // Find the product in the picking's productsToPick array
      const productToPick = picking.productsToPick.find(
        (p) => p.productId === productId && p.variant === variant
      );

      if (!productToPick) {
        throw new Error(
          `Product ${productId} with variant "${variant}" not found in picking ${pickingId}`
        );
      }

      // Get the required quantity for this product
      const requiredQty = productToPick.qty;

      // Find all picking actions for this product in this picking
      const pickingActions = await PickingAction.find({
        pickingId,
        productId,
        variant,
      });

      // Sum up all picked quantities
      const totalPickedQty = pickingActions.reduce(
        (sum, action) => sum + action.pickedQty,
        0
      );

      // The product is considered fully picked if the picked quantity is equal to or greater than required
      return totalPickedQty >= requiredQty;
    } catch (error) {
      logger.error("Error checking if product is picked:", error);
      throw error;
    }
  }

  /**
   * Get picking status with details about picked products
   * @param pickingId Picking ID
   * @returns Detailed status of the picking with product-level status
   */
  async getPickingStatus(pickingId: string): Promise<{
    picking: IPicking;
    pickedProducts: Array<{
      productId: string;
      variant: string;
      required: number;
      picked: number;
      isFullyPicked: boolean;
    }>;
    isCompleted: boolean;
  }> {
    try {
      // Get the picking document
      const picking = await Picking.findOne({
        _id: pickingId,
        isDeleted: false,
      });

      if (!picking) {
        throw new Error(`Picking with ID ${pickingId} not found`);
      }

      // Get all picking actions for this picking
      const pickingActions = await PickingAction.find({ pickingId });

      // Create a map to track picked quantities by product and variant
      const pickedQuantities = new Map<string, number>();

      pickingActions.forEach((action) => {
        const key = `${action.productId}-${action.variant}`;
        pickedQuantities.set(
          key,
          (pickedQuantities.get(key) || 0) + action.pickedQty
        );
      });

      // Generate status for each product
      const pickedProducts = picking.productsToPick.map((product) => {
        const key = `${product.productId}-${product.variant}`;
        const pickedQty = pickedQuantities.get(key) || 0;
        const isFullyPicked = pickedQty >= product.qty;

        return {
          productId: product.productId,
          variant: product.variant,
          required: product.qty,
          picked: pickedQty,
          isFullyPicked,
        };
      });

      // Determine if the entire picking is completed
      const isCompleted = pickedProducts.every((p) => p.isFullyPicked);

      // Update the picking status if needed
      if (isCompleted && picking.status !== PickingStatus.COMPLETED) {
        picking.status = PickingStatus.COMPLETED;
        await picking.save();
      }

      return {
        picking,
        pickedProducts,
        isCompleted,
      };
    } catch (error) {
      logger.error("Error getting picking status:", error);
      throw error;
    }
  }

  /**
   * Complete picking and handle partial fulfillment (if necessary)
   * @param pickingId Picking ID
   * @param userId User who completed the picking
   * @returns Result of the completion operation including any removed orders
   */
  async completePicking(
    pickingId: string,
    userId: string
  ): Promise<{
    success: boolean;
    message: string;
    picking: IPicking;
    removedOrders?: string[];
  }> {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Get the picking document
      const picking = await Picking.findOne({
        _id: pickingId,
        isDeleted: false,
      })
        .session(session)
        .lean();

      if (!picking) {
        throw new Error(`Picking with ID ${pickingId} not found`);
      }

      // Check if already completed
      if (picking.status === PickingStatus.COMPLETED) {
        await session.abortTransaction();
        return {
          success: true,
          message: "Picking was already completed",
          picking,
        };
      }

      // Get the related batch
      const batch = await Batch.findById(picking.batchId).session(session);
      if (!batch) {
        throw new Error(`Batch with ID ${picking.batchId} not found`);
      }

      // Get all orders in the batch
      const orders = await Order.find({
        _id: { $in: batch.orderIds.map((o) => o.id) },
        isDeleted: false,
      }).session(session);

      if (orders.length === 0) {
        throw new Error(`No valid orders found for batch ${picking.batchId}`);
      }

      // Get all picking actions for this picking
      const pickingActions = await PickingAction.find({
        pickingId: picking._id,
      }).session(session);

      // Create a map to track picked quantities by product and variant
      const pickedQuantities = new Map<string, number>();
      pickingActions.forEach((action) => {
        const key = `${action.productId}-${action.sku || "Default"}`;
        pickedQuantities.set(
          key,
          (pickedQuantities.get(key) || 0) + action.pickedQty
        );
      });

      // Check if all required items were picked
      const allItemsFulfilled = picking.productsToPick.every((product) => {
        const key = `${product.productId}-${product.sku || "Default"}`;
        const pickedQty = pickedQuantities.get(key) || 0;
        return pickedQty >= product.qty;
      });

      if (allItemsFulfilled) {
        // All items were picked, mark as completed with no orders removed
        await Picking.findByIdAndUpdate(
          picking._id,
          {
            $set: {
              status: PickingStatus.COMPLETED,
              updatedBy: userId,
            },
          },
          { session }
        );

        // Create audit entry for full fulfillment
        await this.auditService.logAudit({
          entityType: "picking",
          entityId: pickingId,
          action: "completed",
          changedBy: userId,
          newValue: { status: PickingStatus.COMPLETED },
          message: `Picking completed successfully with all items fulfilled`,
          session,
        });

        // Update batch status to "Picking Completed"
        await Batch.findByIdAndUpdate(
          batch._id,
          {
            $set: {
              batchStatus: "Picking Completed",
              updatedBy: userId,
            },
          },
          { session }
        );

        logger.info(`Updated batch ${batch._id} status to Picking Completed`);

        // Get all order IDs in the batch
        const orderRefs = (batch.orderIds || [])
          .map((orderRef) => orderRef.id)
          .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

        // Get the actual order ID strings from the Order model
        const orderDocuments = await Order.find(
          { _id: { $in: orderRefs }, isDeleted: false },
          { orderId: 1 }
        )
          .session(session)
          .lean();

        const orderIdStrings = orderDocuments.map((order) => order.orderId);

        // Update planning records from "Picking" to "Printing" as per the PLANNING_STATUSES enum
        const planningUpdateResult = await Planning.updateMany(
          {
            orderId: { $in: orderIdStrings },
            isDeleted: false,
          },
          {
            $set: {
              planningStatus: "Preview", // Next status in the workflow
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { session }
        );

        logger.info(
          `Updated ${planningUpdateResult.modifiedCount} planning records to Printing status`
        );

        await session.commitTransaction();
        return {
          success: true,
          message: "Picking completed successfully with all items fulfilled",
          picking,
        };
      } else {
        // Partial fulfillment scenario
        // Group orders by product for tracking
        const orderProducts = new Map<string, string[]>();
        orders.forEach((order) => {
          order.products.forEach((product) => {
            if (product.sku) {
              const key = `${product.id}-${product.sku || "Default"}`;
              if (!orderProducts.has(key)) {
                orderProducts.set(key, []);
              }
              orderProducts.get(key)?.push(order.id.toString());
            }
          });
        });

        // Sort orders by date (FIFO)
        orders.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

        // Track which orders to keep and which to remove
        const ordersToKeep = new Set<string>();
        const ordersToRemove = new Set<string>();
        const orderIdsToRemove = new Set<string>();

        // Process each product type
        for (const product of picking.productsToPick) {
          const key = `${product.productId}-${product.sku || "Default"}`;
          const pickedQty = pickedQuantities.get(key) || 0;
          const requiredQty = product.qty;

          // If enough quantity, all orders with this product stay
          if (pickedQty >= requiredQty) {
            const relatedOrders = orderProducts.get(key) || [];
            relatedOrders.forEach((orderId) => ordersToKeep.add(orderId));
            continue;
          }

          // Not enough quantity - decide which orders to keep and which to remove
          let remainingPickedQty = pickedQty;

          // Keep orders in FIFO order until we run out of picked quantity
          for (const order of orders) {
            const orderId = order.id.toString();
            const orderIdGenerated = order.orderId;

            if (ordersToRemove.has(orderId)) {
              // Already marked for removal, skip
              continue;
            }

            const orderProduct = order.products.find(
              (p) => `${product.productId}-${p.sku || "Default"}` === key
            );

            if (!orderProduct) {
              // Order doesn't have this product, keep it
              ordersToKeep.add(orderId);
              continue;
            }

            // Check if we have enough picked quantity for this order
            if (remainingPickedQty >= orderProduct.qty) {
              // Enough picked items to fulfill this order's product
              remainingPickedQty -= orderProduct.qty;
              ordersToKeep.add(orderId);
            } else {
              // Not enough picked items, remove this order
              ordersToRemove.add(orderId);
              orderIdsToRemove.add(orderIdGenerated);
            }
          }
        }

        // Process any orders to be removed
        const removedOrders: string[] = Array.from(ordersToRemove);
        const removedOrderIds: string[] = Array.from(orderIdsToRemove);

        if (removedOrders.length > 0) {
          logger.info(
            `Removing ${removedOrders.length} orders from batch ${batch._id} due to partial fulfillment`
          );

          // Track surplus inventory from removed orders
          for (const orderId of removedOrders) {
            const order = orders.find((o) => o.id.toString() === orderId);
            if (order) {
              // For each product in the removed order, check if any quantity was picked
              for (const orderProduct of order.products) {
                if (!orderProduct.sku) continue;

                // Find the product in the picking's productsToPick array
                const productInPicking = picking.productsToPick.find(
                  (p) => p.sku === orderProduct.sku
                );

                if (!productInPicking) continue;

                // Calculate how much was picked for this product
                const key = `${productInPicking.productId}-${
                  orderProduct.sku || "Default"
                }`;
                const pickedQty = pickedQuantities.get(key) || 0;

                // If anything was picked, create a surplus record
                if (pickedQty > 0) {
                  // Create a surplus record for the quantity that was picked but now needs putback
                  const surplusQty = Math.min(pickedQty, orderProduct.qty);

                  // Find the picking action to get the bin the product was picked from
                  const pickingAction = pickingActions.find(
                    (action) =>
                      action.productId === productInPicking.productId &&
                      action.sku === orderProduct.sku
                  );

                  // Get the bin ID from the picking action
                  const binId = pickingAction
                    ? pickingAction.binPickedFrom
                    : undefined;

                  // Create surplus record with bin information
                  await this.createSurplusRecord(
                    pickingId,
                    orderProduct.id,
                    productInPicking.productName || "Unknown Product",
                    orderProduct.sku,
                    orderProduct.variants?.join(" - ") || "Default",
                    surplusQty,
                    "ORDER_REMOVED",
                    orderId,
                    userId,
                    session,
                    binId // Pass the bin ID
                  );

                  logger.info(
                    `Created surplus of ${surplusQty} for product ${orderProduct.id} from removed order ${orderId}`
                  );
                }
              }
            }
          }

          // Update batch by removing the orders
          await Batch.findByIdAndUpdate(
            batch._id,
            {
              $pull: {
                orderIds: { id: { $in: removedOrders } },
              },
            },
            { session }
          );

          // Reset removed orders to "CREATED" status
          await Order.updateMany(
            { _id: { $in: removedOrders } },
            { $set: { orderStatus: "Created" } },
            { session }
          );

          // Remove orders from any planning
          await this.removeOrdersFromPlanning(removedOrderIds, session);

          // Create audit entry for partial fulfillment
          await this.auditService.logAudit({
            entityType: "picking",
            entityId: pickingId,
            action: "partial_fulfillment",
            changedBy: userId,
            newValue: {
              status: PickingStatus.COMPLETED,
              partialFulfillment: true,
              removedOrders: Array.from(ordersToRemove),
            },
            message: `Picking completed with partial fulfillment. Removed ${removedOrders.length} orders from batch.`,
            session,
          });
        }

        // Mark picking as completed
        await Picking.findByIdAndUpdate(
          picking._id,
          {
            $set: {
              status: PickingStatus.COMPLETED,
              partialFulfillment: removedOrders.length > 0,
              updatedBy: userId,
            },
          },
          { session }
        );

        // Update batch status to "Picking Completed"
        await Batch.findByIdAndUpdate(
          batch._id,
          {
            $set: {
              batchStatus: "Picking Completed",
              updatedBy: userId,
            },
          },
          { session }
        );

        logger.info(`Updated batch ${batch._id} status to Picking Completed`);

        // Get the order IDs for the orders that are kept
        const keptOrders = orders.filter(
          (order) => !removedOrders.includes(order.id.toString())
        );
        const keptOrderIds = keptOrders.map((order) => order.orderId);

        // Update planning records to "Preview" status for the kept orders
        if (keptOrderIds.length > 0) {
          const planningUpdateResult = await Planning.updateMany(
            {
              orderId: { $in: keptOrderIds },
              isDeleted: false,
            },
            {
              $set: {
                planningStatus: "Preview", // Next status in the workflow
                updatedBy: userId,
                updatedAt: new Date(),
              },
            },
            { session }
          );

          logger.info(
            `Updated ${planningUpdateResult.modifiedCount} planning records to Preview status for kept orders`
          );
        }

        // Commit the transaction
        await session.commitTransaction();

        return {
          success: true,
          message:
            removedOrders.length > 0
              ? `Picking completed with partial fulfillment. ${removedOrders.length} orders were removed.`
              : "Picking completed successfully with all items fulfilled",
          picking,
          removedOrders: removedOrders.length > 0 ? removedOrders : undefined,
        };
      }
    } catch (error) {
      // Abort the transaction on error
      await session.abortTransaction();
      logger.error("Error completing picking:", error);
      throw error;
    } finally {
      // End the session
      session.endSession();
    }
  }

  /**
   * Helper method to remove orders from planning
   */
  private async removeOrdersFromPlanning(
    orderIds: string[],
    session: mongoose.ClientSession
  ): Promise<void> {
    // Find all planning records that reference these orders
    const plannings = await Planning.find({
      orderId: { $in: orderIds },
      isDeleted: false,
    }).session(session);

    // For each planning record, delete it
    for (const planning of plannings) {
      await Planning.findByIdAndDelete(planning._id).session(session);
    }
  }

  /**
   * Create a surplus record for excess inventory
   */
  private async createSurplusRecord(
    pickingId: string,
    productId: string,
    productName: string,
    sku: string,
    variant: string,
    quantity: number,
    reason: string,
    orderId: string,
    userId: string,
    session: mongoose.ClientSession,
    binId?: string
  ): Promise<void> {
    // Create a surplus record that will be available for putback
    const surplus = new Surplus({
      pickingId,
      productId,
      productName,
      sku,
      variant,
      quantity,
      reason,
      sourceOrderId: orderId,
      targetBinId: binId, // Store the bin ID for putback
      status: "PENDING_PUTBACK",
      createdBy: userId,
      updatedBy: userId,
    });

    await surplus.save({ session });
  }

  /**
   * Get audit history for a picking
   * @param pickingId Picking ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getPickingAuditHistory(pickingId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "picking",
        pickingId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching audit history for picking ${pickingId}:`,
        error
      );
      throw error;
    }
  }
}
