import mongoose from "mongoose";
import Batch, { IBatch } from "../models/batch.model";
import Order, { IOrder } from "../models/orders.model";
import { getNextSequence } from "../utils/sequence.helper";
import { logger } from "../winston";
import { PlanningService } from "./planning.service";
import Product from "../models/product.model";
import PrintConfig from "../models/printConfig.model";
import { PickingService } from "./picking.service";
import { log } from "console";
import {
  generateBarcodePDF,
  generateBarcodePNG,
  Item,
} from "./barCode.service";
import PDFDocument from "pdfkit";
import { IPlanning } from "../models/planning.model";
import { AuditHistoryService } from "./audit-history.service";

export class BatchService {
  private planningService: PlanningService;
  private pickingService: PickingService;
  private auditService: AuditHistoryService;

  constructor() {
    this.planningService = new PlanningService();
    this.pickingService = new PickingService();
    this.auditService = new AuditHistoryService();
  }

  // Update getBatches to include counts in search
  async getBatches(page: number, limit: number, search?: string) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { batchNumber: { $regex: search, $options: "i" } },
          { type: { $regex: search, $options: "i" } },
          { "merchants.name": { $regex: search, $options: "i" } },
          // Can add numeric search if needed
          // { dtgCount: parseInt(search) || -1 },
          // { dtfCount: parseInt(search) || -1 }
        ];
      }

      const skip = (page - 1) * limit;
      const [batches, total] = await Promise.all([
        Batch.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Batch.countDocuments(query),
      ]);

      return {
        data: batches,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching batches:", error);
      throw error;
    }
  }

  async getBatchById(id: string): Promise<IBatch | null> {
    try {
      return await Batch.findOne({ _id: id, isDeleted: false }).lean();
    } catch (error) {
      logger.error("Error fetching batch by id:", error);
      throw error;
    }
  }

  async updateBatchStatus(
    id: string,
    status: string,
    userId: string = "system"
  ): Promise<IBatch | null> {
    try {
      const batch = await Batch.findById(id);
      if (!batch) {
        throw new Error(`Batch with ID ${id} not found`);
      }

      const oldStatus = batch.batchStatus;

      const updatedBatch = await Batch.findByIdAndUpdate(
        id,
        {
          $set: {
            batchStatus: status,
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Add audit record for status change
      if (updatedBatch) {
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: id,
          action: "status_changed",
          changedBy: userId,
          oldValue: oldStatus,
          newValue: status,
          message: `Batch status updated from ${oldStatus} to ${status}`,
        });
      }

      return updatedBatch;
    } catch (error) {
      logger.error("Error updating batch status:", error);
      throw error;
    }
  }

  async deleteBatch(id: string, userId: string = "system") {
    try {
      const batch = await Batch.findById(id);
      if (!batch) {
        throw new Error(`Batch with ID ${id} not found`);
      }

      const updatedBatch = await Batch.findByIdAndUpdate(
        id,
        {
          $set: {
            isDeleted: true,
            updatedBy: userId,
          },
        },
        { new: true }
      );

      // Add audit record for deletion
      if (updatedBatch) {
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: id,
          action: "deleted",
          changedBy: userId,
          message: `Batch ${batch.batchNumber} marked as deleted`,
        });
      }

      return updatedBatch;
    } catch (error) {
      logger.error("Error deleting batch:", error);
      throw error;
    }
  }

  /**
   * Creates a new batch with planning based on print type requirements
   * @param batchParams Parameters for creating a batch with planning
   * @returns Created batch or error with suggestions
   */
  async createBatchWithPlanning(batchParams: {
    batchType: "RUSH" | "OUTSOURCED" | "IN-HOUSE NON TSHIRT";
    dtgCount?: number;
    dtfCount?: number;
    merchants?: Array<{ id: string; name: string }>;
    orderIds?: Array<{ id: string; name: string }>;
    fromDate: Date;
    toDate: Date;
    userId?: string;
  }): Promise<{
    success: boolean;
    batch?: IBatch;
    message?: string;
    suggestions?: Array<{
      id: string;
      name: string;
      products: Array<{ id: string; printType: string; qty: number }>;
      totalQty: number;
    }>;
  }> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const {
        batchType,
        dtgCount = 0,
        dtfCount = 0,
        merchants = [],
        orderIds = [],
        fromDate,
        toDate,
        userId = "system",
      } = batchParams;

      logger.info("Batch creation parameters:", {
        batchType,
        dtgCount,
        dtfCount,
        merchants: merchants.length,
        orderIds: orderIds.length,
        fromDate,
        toDate,
        userId,
      });

      // Validate that at least one count is provided and is positive
      if (dtgCount <= 0 && dtfCount <= 0) {
        throw new Error(
          "Either DTG count or DTF count must be provided with a positive value"
        );
      }

      // If specific orders are provided
      if (orderIds.length > 0) {
        const result = await this.validateAndProcessProvidedOrders(
          orderIds,
          dtgCount,
          dtfCount,
          session
        );

        if (!result.isValid) {
          // Return suggestions if validation fails
          await session.abortTransaction();
          return {
            success: false,
            message: result.message,
            suggestions: result.suggestions,
          };
        }

        // Create batch with provided orders
        const batch = await this.createBatchFromOrders(
          batchType,
          result.orders!,
          dtgCount,
          dtfCount,
          fromDate,
          toDate,
          userId,
          session
        );

        // Create audit record for batch creation
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: batch.id.toString(),
          action: "created",
          changedBy: userId,
          newValue: batch.toObject(),
          message: `Batch ${batch.batchNumber} created with ${
            result.orders!.length
          } orders`,
          session,
        });

        await session.commitTransaction();
        return { success: true, batch };
      }
      // No specific orders provided, need to find matching orders
      else {
        const result = await this.findBestMatchingOrders(
          dtgCount,
          dtfCount,
          merchants,
          session
        );

        logger.info(
          `Found best matching orders: ${result.orders
            ?.map((o) => o.orderId)
            .join(", ")}`
        );
        if (!result.isValid) {
          // Return error with best available suggestions
          await session.abortTransaction();
          return {
            success: false,
            message: result.message,
            suggestions: result.suggestions,
          };
        }

        logger.info("result.orders:", { orders: result.orders });

        // Create batch with best matching orders
        const orderRefs = (result.orders ?? []).map((order) => ({
          id: order.id.toString(),
          name: order.orderId,
        }));

        const batch = await this.createBatchFromOrders(
          batchType,
          result.orders!,
          dtgCount,
          dtfCount,
          fromDate,
          toDate,
          userId,
          session
        );

        // Create audit record for batch creation
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: batch.id.toString(),
          action: "created",
          changedBy: userId,
          newValue: batch.toObject(),
          message: `Batch ${batch.batchNumber} created with ${
            result.orders!.length
          } orders`,
          session,
        });

        await session.commitTransaction();
        return { success: true, batch };
      }
    } catch (error) {
      await session.abortTransaction();
      logger.error("Error creating batch with planning:", error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Validates and processes orders provided explicitly for batch creation
   * @param orderIds Array of order IDs to include in the batch
   * @param dtgCount Required DTG count
   * @param dtfCount Required DTF count
   * @param session Mongoose session
   * @returns Validation result with orders or suggestions
   */
  private async validateAndProcessProvidedOrders(
    orderIds: Array<{ id: string; name: string }>,
    dtgCount: number,
    dtfCount: number,
    session: mongoose.ClientSession
  ): Promise<{
    isValid: boolean;
    message?: string;
    orders?: IOrder[];
    suggestions?: Array<any>;
  }> {
    // Fetch orders and related products
    const orders = await Order.find({
      _id: { $in: orderIds.map((o) => o.id) },
      orderStatus: "Created",
      isDeleted: false,
    }).session(session);

    logger.info(`Found orders: ${orders.map((o) => o.id).join(", ")}`);

    // Check if all orders were found
    if (orders.length !== orderIds.length) {
      const foundIds = orders.map((o) => o.id.toString());
      const missingIds = orderIds
        .filter((o) => !foundIds.includes(o.id))
        .map((o) => o.name || o.id);

      return {
        isValid: false,
        message: `Orders not found or not in 'Created' status: ${missingIds.join(
          ", "
        )}`,
      };
    }

    // Check if any order is already in production
    const inProductionOrders = orders.filter(
      (order) => order.orderStatus !== "Created"
    );
    if (inProductionOrders.length > 0) {
      return {
        isValid: false,
        message: `Orders already in production: ${inProductionOrders
          .map((o) => o.orderId)
          .join(", ")}`,
      };
    }

    // Map product SKUs from all orders
    const productSkus = new Set<string>();
    orders.forEach((order) => {
      order.products.forEach((product) => {
        if (product.sku) {
          productSkus.add(product.sku);
        }
      });
    });

    // Fetch products based on variant configurations SKU
    const products = await Product.find({
      [`variantConfigurations`]: { $exists: true },
      isDeleted: false,
    })
      .populate("printTypes")
      .session(session);

    // Filter products that have matching SKUs in their variantConfigurations
    const filteredProducts = products.filter((product) => {
      logger.info("Checking configurations for product:", product.id);

      // Check if variantConfigurations exists
      const productObj = product.toObject();
      if (!productObj.variantConfigurations && !product.variantConfigurations) {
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

    // Create a mapping from SKU to product
    const skuToProductMap = new Map<string, any>();
    const skuPrintTypeMap = new Map<string, string>();

    logger.info(
      `Filtered products with variant configurations: ${filteredProducts.length}`
    );

    filteredProducts.forEach((product) => {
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
            skuToProductMap.set(variantConfig.inventory.sku, product);

            // Extract print type from variant configuration or product level
            let printType = "Unknown";

            // First try to get from variant configuration
            if (
              variantConfig &&
              variantConfig.printConfigurations &&
              variantConfig.printConfigurations.length > 0
            ) {
              printType = variantConfig.printConfigurations[0].name;
            }
            // If not found in variant config, try product level printTypes
            else if (
              product.printTypes &&
              Array.isArray(product.printTypes) &&
              product.printTypes.length > 0
            ) {
              // If printTypes is populated, get the name, otherwise use as string
              printType =
                typeof product.printTypes[0] === "object"
                  ? (product.printTypes[0] as any).name
                  : product.printTypes[0];
            }

            // Map the SKU to its print type
            skuPrintTypeMap.set(variantConfig.inventory.sku, printType);
          }
        }
      } else {
        // Handle plain object
        const productObj = product.toObject();
        Object.entries(productObj.variantConfigurations || {}).forEach(
          ([variantKey, variantConfig]) => {
            if (
              variantConfig?.inventory?.sku &&
              productSkus.has(variantConfig.inventory.sku)
            ) {
              skuToProductMap.set(variantConfig.inventory.sku, product);

              // Extract print type from variant configuration or product level
              let printType = "Unknown";

              // First try to get from variant configuration
              if (
                variantConfig &&
                variantConfig.printConfigurations &&
                variantConfig.printConfigurations.length > 0
              ) {
                printType = variantConfig.printConfigurations[0].name;
              }
              // If not found in variant config, try product level printTypes
              else if (
                product.printTypes &&
                Array.isArray(product.printTypes) &&
                product.printTypes.length > 0
              ) {
                // If printTypes is populated, get the name, otherwise use as string
                printType =
                  typeof product.printTypes[0] === "object"
                    ? (product.printTypes[0] as any).name
                    : product.printTypes[0];
              }

              // Map the SKU to its print type
              skuPrintTypeMap.set(variantConfig.inventory.sku, printType);
            }
          }
        );
      }
    });

    logger.info(
      `SKU to product mapping created with ${skuToProductMap.size} entries`
    );

    // Count DTG and DTF products in the orders using cumulative approach
    let cumulativeDtgCount = 0;
    let cumulativeDtfCount = 0;

    // Also track products by their print type for validation
    const orderProductDetails: Array<{
      orderId: string;
      orderName: string;
      products: Array<{ id: string; printType: string; qty: number }>;
      totalQty: number;
    }> = [];
    orders.forEach((order) => {
      const orderDetail = {
        orderId: order.id.toString(),
        orderName: order.orderId,
        products: [] as Array<{
          id: string;
          printType: string;
          qty: number;
          sku?: string;
        }>,
        totalQty: 0,
      };

      let orderDtgCount = 0;
      let orderDtfCount = 0;

      order.products.forEach((product) => {
        let printType: string | undefined = undefined;
        if (product.sku) {
          printType = skuPrintTypeMap.get(product.sku);
        }

        if (printType) {
          const quantity = product.qty || 1;
          orderDetail.products.push({
            id: product.id,
            sku: product.sku,
            printType,
            qty: quantity,
          });

          if (printType === "DTG") {
            orderDtgCount += quantity;
          } else if (printType === "DTF") {
            orderDtfCount += quantity;
          }
        }
      });

      // Add to cumulative counts
      cumulativeDtgCount += orderDtgCount;
      cumulativeDtfCount += orderDtfCount;
      orderDetail.totalQty = orderDtgCount + orderDtfCount;
      orderProductDetails.push(orderDetail);
    });

    // Check if minimum requirements are satisfied (not exact match)
    const dtgSatisfied = dtgCount === 0 || cumulativeDtgCount >= dtgCount;
    const dtfSatisfied = dtfCount === 0 || cumulativeDtfCount >= dtfCount;

    if (!dtgSatisfied || !dtfSatisfied) {
      return {
        isValid: false,
        message: `Selected orders don't satisfy minimum requirements. Required: DTG>=${dtgCount}, DTF>=${dtfCount}. Found: DTG=${cumulativeDtgCount}, DTF=${cumulativeDtfCount}`,
        suggestions: orderProductDetails,
      };
    }

    // All validations passed
    return {
      isValid: true,
      orders,
    };
  }

  /**
   * Finds best matching orders to satisfy DTG and DTF count requirements
   * Using a FIFO approach with cumulative processing until both conditions are met
   * @param dtgCount Minimum DTG count required
   * @param dtfCount Minimum DTF count required
   * @param merchants Optional filter by merchants
   * @param session Mongoose session
   * @returns Best matching orders or suggestions
   */
  private async findBestMatchingOrders(
    dtgCount: number,
    dtfCount: number,
    merchants: Array<{ id: string; name: string }> = [],
    session: mongoose.ClientSession
  ): Promise<{
    isValid: boolean;
    message?: string;
    orders?: IOrder[];
    suggestions?: Array<any>;
  }> {
    const query: any = {
      orderStatus: "Created",
      isDeleted: false,
    };

    if (merchants.length > 0) {
      query["merchant.id"] = { $in: merchants.map((m) => m.id) };
    }

    const eligibleOrders = await Order.find(query)
      .sort({ createdAt: 1 })
      .session(session);

    if (eligibleOrders.length === 0) {
      return { isValid: false, message: "No eligible orders found" };
    }

    const skuPrintTypeMap = await this.buildSkuToPrintTypeMap(
      eligibleOrders,
      session
    );

    const {
      selectedOrders,
      cumulativeDtgCount,
      cumulativeDtfCount,
    } = this.selectOrdersForPrintType(
      eligibleOrders,
      skuPrintTypeMap,
      dtgCount,
      dtfCount
    );

    const dtgSatisfied = dtgCount === 0 || cumulativeDtgCount >= dtgCount;
    const dtfSatisfied = dtfCount === 0 || cumulativeDtfCount >= dtfCount;

    if (!dtgSatisfied || !dtfSatisfied) {
      const suggestions = this.createSuggestionsFromOrders(
        eligibleOrders,
        skuPrintTypeMap
      );
      return {
        isValid: false,
        message: `Insufficient stock to meet requirements. Required: DTG >= ${dtgCount}, DTF >= ${dtfCount}. Available: DTG=${cumulativeDtgCount}, DTF=${cumulativeDtfCount}`,
        suggestions,
      };
    }

    logger.info(
      `Final selection: ${selectedOrders.length} orders with DTG=${cumulativeDtgCount}, DTF=${cumulativeDtfCount}`
    );

    return {
      isValid: true,
      orders: selectedOrders,
    };
  }

  /**
   * Helper to select orders for DTG/DTF requirements.
   */
  private selectOrdersForPrintType(
    eligibleOrders: IOrder[],
    skuPrintTypeMap: Map<string, string>,
    dtgCount: number,
    dtfCount: number
  ): {
    selectedOrders: IOrder[];
    cumulativeDtgCount: number;
    cumulativeDtfCount: number;
  } {
    const selectedOrders: IOrder[] = [];
    let cumulativeDtgCount = 0;
    let cumulativeDtfCount = 0;

    logger.info(
      `Starting FIFO processing - Target: DTG >= ${dtgCount}, DTF >= ${dtfCount}`
    );

    for (const order of eligibleOrders) {
      let orderDtgCount = 0;
      let orderDtfCount = 0;

      for (const product of order.products) {
        if (product.sku && skuPrintTypeMap.has(product.sku)) {
          const printType = skuPrintTypeMap.get(product.sku);
          const quantity = product.qty || 1;

          if (printType === "DTG") {
            orderDtgCount += quantity;
          } else if (printType === "DTF") {
            orderDtfCount += quantity;
          }
        }
      }

      selectedOrders.push(order);
      cumulativeDtgCount += orderDtgCount;
      cumulativeDtfCount += orderDtfCount;

      logger.info(
        `Processed Order ${order.orderId}: DTG=${orderDtgCount}, DTF=${orderDtfCount}. Cumulative: DTG=${cumulativeDtgCount}, DTF=${cumulativeDtfCount}`
      );

      const dtgSatisfied = dtgCount === 0 || cumulativeDtgCount >= dtgCount;
      const dtfSatisfied = dtfCount === 0 || cumulativeDtfCount >= dtfCount;

      if (dtgSatisfied && dtfSatisfied) {
        logger.info(
          `Both conditions satisfied with ${selectedOrders.length} orders.`
        );
        break;
      }
    }

    return { selectedOrders, cumulativeDtgCount, cumulativeDtfCount };
  }

  /**
   * Builds a map from SKU to its print type (DTG/DTF) for a given list of orders.
   * @param orders The orders to process.
   * @param session The Mongoose session.
   * @returns A Map where keys are SKUs and values are print types.
   */
  private async buildSkuToPrintTypeMap(
    orders: IOrder[],
    session: mongoose.ClientSession
  ): Promise<Map<string, string>> {
    const productSkus = new Set<string>();
    orders.forEach((order) => {
      order.products.forEach((product) => {
        if (product.sku) {
          productSkus.add(product.sku);
        }
      });
    });

    logger.info(
      `Found ${productSkus.size} unique SKUs from orders:`,
      Array.from(productSkus)
    );

    if (productSkus.size === 0) {
      return new Map();
    }

    // Query products with variant configurations
    const products = await Product.find({
      variantConfigurations: { $exists: true },
      isDeleted: false,
    })
      .populate("printTypes")
      .session(session);

    logger.info(
      `Found ${products.length} products with variant configurations`
    );

    const skuPrintTypeMap = new Map<string, string>();

    products.forEach((product, index) => {
      logger.info(
        `Processing product ${index + 1}/${products.length}: ${product.title}`
      );

      const productObj = product.toObject();
      const variantConfigs =
        product.variantConfigurations instanceof Map
          ? product.variantConfigurations
          : productObj.variantConfigurations;

      if (!variantConfigs) {
        logger.info(`Product ${product.title} has no variant configurations`);
        return;
      }

      // Handle both Map and Object forms
      let configEntries: Array<[string, any]> = [];

      if (product.variantConfigurations instanceof Map) {
        configEntries = Array.from(product.variantConfigurations.entries());
        logger.info(
          `Product ${product.title} has Map with ${configEntries.length} entries`
        );
      } else {
        configEntries = Object.entries(productObj.variantConfigurations || {});
        logger.info(
          `Product ${product.title} has Object with ${configEntries.length} entries`
        );
      }

      configEntries.forEach(([variantKey, variantConfig]) => {
        const sku = variantConfig?.inventory?.sku;
        logger.info(
          `Checking variant ${variantKey}: SKU=${sku}, hasInventory=${!!variantConfig?.inventory}`
        );

        if (sku && productSkus.has(sku)) {
          logger.info(`Found matching SKU: ${sku} for variant ${variantKey}`);

          let printType = "Unknown";

          // First try to get from variant configuration
          if (
            variantConfig.printConfigurations &&
            variantConfig.printConfigurations.length > 0
          ) {
            printType = variantConfig.printConfigurations[0].name;
            logger.info(`Found print type from variant config: ${printType}`);
          }
          // Fallback to product-level print type
          else if (product.printTypes && product.printTypes.length > 0) {
            const pType = product.printTypes[0];
            printType = typeof pType === "object" ? (pType as any).name : pType;
            logger.info(`Found print type from product level: ${printType}`);
          }

          skuPrintTypeMap.set(sku, printType);
          logger.info(`Mapped SKU ${sku} to print type ${printType}`);
        } else if (sku) {
          logger.info(
            `SKU ${sku} not in order SKUs list. Available order SKUs:`,
            Array.from(productSkus)
          );
          logger.info(`SKU comparison details:`, {
            productSku: sku,
            orderSkus: Array.from(productSkus),
            exactMatch: productSkus.has(sku),
            skuLength: sku.length,
            orderSkuLengths: Array.from(productSkus).map((s) => ({
              sku: s,
              length: s.length,
            })),
          });
        }
      });
    });

    logger.info(
      `Built SKU-to-PrintType map with ${skuPrintTypeMap.size} entries:`,
      Array.from(skuPrintTypeMap.entries())
    );

    return skuPrintTypeMap;
  }

  /**
   * Creates suggestions based on available orders.
   * @param orders A list of orders to generate suggestions from.
   * @param skuPrintTypeMap A map of SKUs to their print types.
   * @returns An array of suggestion objects.
   */
  private createSuggestionsFromOrders(
    orders: IOrder[],
    skuPrintTypeMap: Map<string, string>
  ) {
    return orders.slice(0, 10).map((order) => {
      let orderDtgCount = 0;
      let orderDtfCount = 0;
      const products: Array<{ id: string; printType: string; qty: number }> =
        [];

      order.products.forEach((product) => {
        if (product.sku && skuPrintTypeMap.has(product.sku)) {
          const printType = skuPrintTypeMap.get(product.sku) || "Unknown";
          const quantity = product.qty || 1;

          products.push({
            id: product.id,
            printType,
            qty: quantity,
          });

          if (printType === "DTG") {
            orderDtgCount += quantity;
          } else if (printType === "DTF") {
            orderDtfCount += quantity;
          }
        }
      });

      return {
        id: order._id,
        name: order.orderId,
        products,
        dtgCount: orderDtgCount,
        dtfCount: orderDtfCount,
        totalQty: orderDtgCount + orderDtfCount,
      };
    });
  }

  /**
   * Finds the best combination of orders that exactly match the required count
   * Uses a greedy approach first (FIFO), then tries backtracking if needed
   * @param orderItems Array of order items with counts
   * @param targetCount Target count to match
   * @returns Result with selected orders or closest match
   */
  private findBestOrderCombination(
    orderItems: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }>,
    targetCount: number
  ): {
    exactMatch: boolean;
    selectedOrders: typeof orderItems;
    closestOrders: typeof orderItems;
  } {
    // If target is 0, no orders needed
    if (targetCount === 0) {
      return {
        exactMatch: true,
        selectedOrders: [],
        closestOrders: [],
      };
    }

    // Sort by creation date (FIFO)
    const sortedItems = [...orderItems].sort(
      (a, b) => a.order.createdAt.getTime() - b.order.createdAt.getTime()
    );

    // Try greedy approach first (FIFO)
    let currentSum = 0;
    let selectedOrders: typeof orderItems = [];

    for (const item of sortedItems) {
      if (currentSum + item.count <= targetCount) {
        selectedOrders.push(item);
        currentSum += item.count;

        if (currentSum === targetCount) {
          // Found exact match with greedy approach
          return {
            exactMatch: true,
            selectedOrders,
            closestOrders: [],
          };
        }
      }
    }

    // If greedy didn't find exact match, try backtracking
    const result = this.findSubsetWithSum(sortedItems, targetCount);

    if (result.exactMatch) {
      return {
        exactMatch: true,
        selectedOrders: result.selectedOrders,
        closestOrders: [],
      };
    }

    // If no exact match, return closest orders as suggestions
    // (prioritizing FIFO - oldest orders first)
    let closestSum = 0;
    const closestOrders: typeof orderItems = [];

    for (const item of sortedItems) {
      if (closestSum + item.count <= targetCount) {
        closestOrders.push(item);
        closestSum += item.count;
      }
    }

    return {
      exactMatch: false,
      selectedOrders: [],
      closestOrders:
        closestOrders.length > 0 ? closestOrders : sortedItems.slice(0, 10), // Limit to 10 suggestions
    };
  }

  /**
   * Uses backtracking to find a subset of orders that sum exactly to target
   * @param items Array of order items with counts
   * @param target Target count to match
   * @returns Result with selected orders or empty array
   */
  private findSubsetWithSum(
    items: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }>,
    target: number
  ): {
    exactMatch: boolean;
    selectedOrders: typeof items;
  } {
    // Use dynamic programming approach for subset sum problem
    // Create a table where dp[i][j] represents whether a subset of items[0...i-1] has sum equal to j
    const n = items.length;
    const dp: boolean[][] = Array(n + 1)
      .fill(null)
      .map(() => Array(target + 1).fill(false));

    // Empty set has sum 0
    for (let i = 0; i <= n; i++) {
      dp[i][0] = true;
    }

    // Fill the dp table
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= target; j++) {
        if (j < items[i - 1].count) {
          dp[i][j] = dp[i - 1][j];
        } else {
          dp[i][j] = dp[i - 1][j] || dp[i - 1][j - items[i - 1].count];
        }
      }
    }

    // If there's no solution that equals the target sum
    if (!dp[n][target]) {
      return {
        exactMatch: false,
        selectedOrders: [],
      };
    }

    // Backtrack to find the items in the solution
    const selectedOrders: typeof items = [];
    let remainingSum = target;

    for (let i = n; i > 0 && remainingSum > 0; i--) {
      // If the current item is included in the solution
      if (!dp[i - 1][remainingSum]) {
        selectedOrders.push(items[i - 1]);
        remainingSum -= items[i - 1].count;
      }
    }

    return {
      exactMatch: true,
      selectedOrders,
    };
  }

  /**
   * Creates a batch from the provided orders and updates their status
   * @param batchType Type of batch
   * @param orders Orders to include in the batch
   * @param dtgCount DTG count
   * @param dtfCount DTF count
   * @param fromDate From date
   * @param toDate To date
   * @param userId User ID
   * @param session Mongoose session
   * @returns Created batch
   */
  private async createBatchFromOrders(
    batchType: "RUSH" | "OUTSOURCED" | "IN-HOUSE NON TSHIRT",
    orders: IOrder[],
    dtgCount: number,
    dtfCount: number,
    fromDate: Date,
    toDate: Date,
    userId: string = "system",
    session: mongoose.ClientSession
  ): Promise<IBatch> {
    // Extract unique merchants from orders
    const merchantsMap = new Map<string, { id: string; name: string }>();

    orders.forEach((order) => {
      merchantsMap.set(order.merchant.id, {
        id: order.merchant.id,
        name: order.merchant.name,
      });
    });

    const merchants = Array.from(merchantsMap.values());

    // Create order references for batch
    const orderRefs = orders.map((order) => ({
      id: order.id.toString(),
      name: order.orderId,
    }));

    // Calculate total quantity for counters
    const totalQuantity = orders.reduce((sum, order) => {
      return (
        sum +
        order.products.reduce((productSum, product) => {
          return productSum + (product.qty || 0);
        }, 0)
      );
    }, 0);

    // Create batch
    const batchNumber = await getNextSequence("batch", "BAT");

    logger.info("Creating batch with:", {
      batchNumber,
      batchType,
      type: batchType,
      merchants: merchants?.length || 0,
      orderIds: orderRefs?.length || 0,
    });

    const batch = new Batch({
      batchNumber,
      type: batchType,
      merchants,
      orderIds: orderRefs,
      fromDate,
      toDate,
      dtgCount,
      dtfCount,
      toPick: totalQuantity,
      toPrint: totalQuantity,
      toQc: totalQuantity,
      batchStatus: "Planning",
      createdBy: userId,
      updatedBy: userId,
    });

    const savedBatch = await batch.save({ session });

    // Find and update Planning records by UID
    const planningUpdatePromises: Promise<any>[] = [];
    const auditPromises: Promise<any>[] = [];

    for (const order of orders) {
      const totalQty = order.products.reduce(
        (sum, product) => sum + (product.qty || 0),
        0
      );

      for (let counter = 1; counter <= order.products.length; counter++) {
        // Generate UID using the same logic: orderId-counter-totalQty
        const uid = `${order.orderId}-${counter}-${totalQty}`;

        logger.info(`Looking for Planning record with UID: ${uid}`);

        // Find and update the Planning record
        const updatePromise = mongoose
          .model<IPlanning>("Planning")
          .findOneAndUpdate(
            { uid: uid, isDeleted: false },
            {
              $set: {
                batchId: savedBatch.id.toString(),
                updatedBy: userId,
                updatedAt: new Date(),
              },
            },
            { new: true, session }
          )
          .then((updatedPlanning) => {
            if (updatedPlanning) {
              logger.info(
                `Updated Planning record ${updatedPlanning.planId} with batch ID ${savedBatch.id}`
              );

              // Create audit record for the update
              return this.auditService.logAudit({
                entityType: "planning",
                entityId: updatedPlanning.id.toString(),
                uid: updatedPlanning.uid,
                orderId: updatedPlanning.orderId,
                action: "batch_assigned",
                changedBy: userId,
                oldValue: { batchId: null },
                newValue: { batchId: savedBatch.id.toString() },
                message: `Planning record assigned to batch ${savedBatch.batchNumber}`,
                session,
              });
            } else {
              logger.warn(`No Planning record found with UID: ${uid}`);
              return null;
            }
          })
          .catch((error) => {
            logger.error(
              `Error updating Planning record with UID ${uid}:`,
              error
            );
            return null;
          });

        planningUpdatePromises.push(updatePromise);
      }
    }

    // Wait for all Planning updates to complete
    try {
      const updateResults = await Promise.all(planningUpdatePromises);
      const successfulUpdates = updateResults.filter(
        (result) => result !== null
      ).length;
      logger.info(
        `Successfully updated ${successfulUpdates} Planning records with batch ID ${savedBatch.id}`
      );
    } catch (error) {
      logger.error("Error updating Planning records:", error);
      // Don't throw here as the batch creation should still succeed
    }

    // Update order statuses
    await Order.updateMany(
      { _id: { $in: orders.map((o) => o._id) } },
      {
        $set: {
          orderStatus: "In Production",
          batchId: savedBatch.id,
          updatedBy: userId,
        },
      },
      { session }
    );

    return savedBatch;
  }

  /**
   * Mark a batch as eligible for picking and automatically create a picking record
   * @param id Batch ID
   * @param userId User ID
   * @returns Object containing the updated batch and picking record or error
   */
  async markBatchEligibleForPickingAndCreatePicking(
    id: string,
    userId: string = "system"
  ): Promise<{
    batch: IBatch | null;
    picking?: any;
    pickingError?: string;
  }> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Step 1: Mark the batch as eligible for picking
      const batch = await Batch.findByIdAndUpdate(
        id,
        {
          $set: {
            isEligibleForPicking: true,
            pickingEligibilityMarkedBy: userId,
            pickingEligibilityMarkedAt: new Date(),
            updatedBy: userId,
          },
        },
        { new: true, session }
      );

      if (!batch) {
        await session.abortTransaction();
        session.endSession();
        return { batch: null };
      }

      // Add audit for eligibility status change
      await this.auditService.logAudit({
        entityType: "batch",
        entityId: id,
        action: "picking_eligibility_changed",
        changedBy: userId,
        oldValue: false,
        newValue: true,
        message: `Batch ${batch.batchNumber} marked as eligible for picking`,
        session,
      });

      // Step 2: Create a picking record for this batch
      try {
        const picking = await this.pickingService.createPickingForBatch(
          id,
          userId,
          session
        );

        // If everything is successful, commit the transaction
        await session.commitTransaction();
        session.endSession();

        return { batch, picking };
      } catch (pickingError: any) {
        // If picking creation fails, still commit the batch eligibility update
        // but return the error as well
        await session.commitTransaction();
        session.endSession();

        logger.error(`Error creating picking for batch ${id}:`, pickingError);
        return {
          batch,
          pickingError:
            pickingError.message || "Failed to create picking record",
        };
      }
    } catch (error: any) {
      // If marking batch as eligible fails, abort the transaction
      await session.abortTransaction();
      session.endSession();

      logger.error("Error marking batch eligible for picking:", error);
      throw error;
    }
  }

  /**
   * Get audit history for a batch
   * @param batchId Batch ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getBatchAuditHistory(batchId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "batch",
        batchId,
        page,
        limit
      );
    } catch (error) {
      logger.error(`Error fetching audit history for batch ${batchId}:`, error);
      throw error;
    }
  }

  /**
   * Generate barcode PDF for a batch
   * @param batchId Batch ID
   * @returns Buffer containing PDF with barcodes
   */
  async generateBatchBarcodePDF(batchId: string): Promise<Buffer> {
    try {
      logger.info(`Generating barcode PDF for batch ${batchId}`);

      // Find the batch
      const batch = await Batch.findOne({
        _id: batchId,
        isDeleted: false,
      }).lean();

      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      // Find all planning records for this batch
      const planningRecords = await mongoose
        .model<IPlanning>("Planning")
        .find({
          batchId: batchId,
          isDeleted: false,
        })
        .lean();

      if (!planningRecords || planningRecords.length === 0) {
        throw new Error(`No planning records found for batch ${batchId}`);
      }

      logger.info(
        `Found ${planningRecords.length} planning records for batch ${batchId}`
      );

      // Create PDF with custom layout
      const doc = new PDFDocument({
        autoFirstPage: false,
        size: "A4",
        margin: 20,
        layout: "portrait",
      });

      // Create buffer stream to capture PDF output
      const buffers: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => buffers.push(chunk));

      // Promise to resolve when PDF is finished
      const finished = new Promise<Buffer>((resolve) => {
        doc.on("end", () => resolve(Buffer.concat(buffers)));
      });

      // Add first page
      doc.addPage();

      // Add batch header
      doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .text(`Batch: ${batch.batchNumber}`, { align: "center" })
        .moveDown();

      // Set up grid layout for 4 barcodes per row
      const itemsPerRow = 2;
      const itemWidth = (doc.page.width - 40) / itemsPerRow;
      const itemHeight = 125; // Height for each barcode + text
      let currentX = 20;
      let currentY = doc.y;
      let itemsOnPage = 0;
      const maxItemsPerPage = 8; // Adjust based on space needed (4 rows of 2 items each)

      // Process each planning record
      for (let i = 0; i < planningRecords.length; i++) {
        const record = planningRecords[i];

        // Check if we need a new page
        if (itemsOnPage >= maxItemsPerPage) {
          doc.addPage();
          currentX = 20;
          currentY = 40; // Reset Y position for new page
          itemsOnPage = 0;
        }

        // Check if we need a new row
        if (itemsOnPage % itemsPerRow === 0 && itemsOnPage > 0) {
          currentX = 20;
          currentY += itemHeight;
        }

        // Generate barcode image for the planning UID
        const barcodeImg = await generateBarcodePNG(record.uid, {
          bcid: "code128",
          scale: 3,
          height: 10,
          includetext: false,
        });

        // Save current position
        const itemStartY = currentY;

        // Set position for this barcode cell
        doc.rect(currentX, currentY, itemWidth, itemHeight).stroke(); // Draw cell border

        // Add product name (centered)
        doc
          .fontSize(10)
          .font("Helvetica-Bold")
          .text(record.product.name, currentX + 5, currentY + 5, {
            width: itemWidth - 10,
            align: "center",
            height: 20,
          });

        // Add barcode image (centered)
        const imgWidth = Math.min(itemWidth - 20, 200);
        doc.image(
          barcodeImg,
          currentX + (itemWidth - imgWidth) / 2,
          currentY + 30,
          {
            fit: [imgWidth, 50],
            align: "center",
          }
        );

        // Add UID text below barcode (centered)
        doc
          .fontSize(9)
          .font("Helvetica")
          .text(record.uid, currentX + 5, currentY + 85, {
            width: itemWidth - 10,
            align: "center",
          });

        // Add small order ID reference at bottom of cell
        doc
          .fontSize(7)
          .font("Helvetica")
          .text(`Order: ${record.orderId}`, currentX + 5, currentY + 100, {
            width: itemWidth - 10,
            align: "center",
          });

        // Move to next column
        currentX += itemWidth;
        itemsOnPage++;
      }

      // Finalize the PDF
      doc.end();
      const pdfBuffer = await finished;
      return pdfBuffer;
    } catch (error) {
      logger.error(`Error generating barcode PDF for batch ${batchId}:`, error);
      throw error;
    }
  }
}
