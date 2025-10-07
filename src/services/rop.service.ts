import { logger } from "../winston";
import Product from "../models/product.model";
import SalesHistory from "../models/salesHistory.model";
import ROPOrder from "../models/ropOrder.model";
import PurchaseOrder from "../models/purchaseOrder.model";
import ProductItem from "../models/productItem.model";

interface ROPCalculationResult {
  productId: string;
  variantKey: string;
  sku: string;
  productName: string;
  variantCombination: string;
  currentStock: number;
  pendingQuantity: number;
  yetToBeReceived: number;
  averageDailyUsage: number;
  maximumDailyUsage: number;
  leadTimeDemand: number;
  safetyStock: number;
  rop: number;
  estimatedQuantity: number;
  toOrderQuantity: number;
  avgLeadTimeDays: number;
  maxLeadTimeDays: number;
}

export class ROPService {
  /**
   * Calculate Average Daily Usage
   * Formula: (Total sales in last 30 days) / 30
   */
  private async calculateAverageDailyUsage(
    sku: string
  ): Promise<number> {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const salesData = await SalesHistory.find({
        sku,
        date: { $gte: thirtyDaysAgo },
      });

      const totalSales = salesData.reduce(
        (sum, record) => sum + record.quantitySold + record.quantityConsumed,
        0
      );

      const averageDailyUsage = totalSales / 30;
      return Math.round(averageDailyUsage * 100) / 100; // Round to 2 decimals
    } catch (error) {
      logger.error(`Error calculating average daily usage for ${sku}:`, error);
      return 0;
    }
  }

  /**
   * Calculate Maximum Daily Usage
   * Formula: Average of top 7 highest sales days from last 30 days
   */
  private async calculateMaximumDailyUsage(
    sku: string
  ): Promise<number> {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      // Group sales by date and sum quantities
      const salesByDate = await SalesHistory.aggregate([
        {
          $match: {
            sku,
            date: { $gte: thirtyDaysAgo },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$date" },
            },
            dailyTotal: {
              $sum: { $add: ["$quantitySold", "$quantityConsumed"] },
            },
          },
        },
        {
          $sort: { dailyTotal: -1 },
        },
        {
          $limit: 7, // Top 7 days
        },
      ]);

      if (salesByDate.length === 0) {
        return 0;
      }

      const totalTopSales = salesByDate.reduce(
        (sum, day) => sum + day.dailyTotal,
        0
      );

      const maxDailyUsage = totalTopSales / salesByDate.length;
      return Math.round(maxDailyUsage * 100) / 100; // Round to 2 decimals
    } catch (error) {
      logger.error(`Error calculating maximum daily usage for ${sku}:`, error);
      return 0;
    }
  }

  /**
   * Get current stock for a variant
   */
  private async getCurrentStock(
    productId: string,
    variantKey: string
  ): Promise<number> {
    try {
      const product = await Product.findById(productId);
      if (!product || !product.variantConfigurations) {
        return 0;
      }

      const variant = product.variantConfigurations.get(variantKey);
      if (!variant || !variant.inventory) {
        return 0;
      }

      // Get available/on-hand stock
      return variant.inventory.location?.available || 0;
    } catch (error) {
      logger.error("Error getting current stock:", error);
      return 0;
    }
  }

  /**
   * Get pending quantity from open Purchase Orders
   */
  private async getPendingQuantity(sku: string): Promise<number> {
    try {
      const openPOs = await PurchaseOrder.find({
        status: { $in: ["open", "draft"] },
        "line_items.item_id": sku,
      });

      let pendingQty = 0;

      for (const po of openPOs) {
        const lineItem = po.line_items?.find(
          (item: any) => item.item_id === sku
        );
        if (lineItem) {
          pendingQty += lineItem.quantity || 0;
        }
      }

      return pendingQty;
    } catch (error) {
      logger.error("Error getting pending quantity:", error);
      return 0;
    }
  }

  /**
   * Get yet to be received quantity (from pending shipments/receives)
   */
  private async getYetToBeReceived(sku: string): Promise<number> {
    try {
      // This would come from PurchaseReceive or shipment tracking
      // For now, returning 0 - can be enhanced based on your shipment tracking
      return 0;
    } catch (error) {
      logger.error("Error getting yet to be received:", error);
      return 0;
    }
  }

  /**
   * Calculate ROP for a specific product variant
   */
  async calculateROPForVariant(
    productId: string,
    variantKey: string,
    sku: string
  ): Promise<ROPCalculationResult | null> {
    try {
      const product = await Product.findById(productId);
      if (!product) {
        logger.error(`Product not found: ${productId}`);
        return null;
      }

      const variant = product.variantConfigurations?.get(variantKey);
      if (!variant) {
        logger.error(`Variant not found: ${variantKey}`);
        return null;
      }

      // Get lead times from product
      const avgLeadTimeDays = product.avgLeadTimeDays || 0;
      const maxLeadTimeDays = product.maxLeadTimeDays || 0;

      if (avgLeadTimeDays === 0 || maxLeadTimeDays === 0) {
        logger.warn(
          `Lead times not configured for product ${productId}, skipping ROP calculation`
        );
        return null;
      }

      // Step 1: Calculate Average Daily Usage
      const averageDailyUsage = await this.calculateAverageDailyUsage(sku);

      // Step 2: Calculate Maximum Daily Usage
      const maximumDailyUsage = await this.calculateMaximumDailyUsage(sku);

      if (averageDailyUsage === 0 && maximumDailyUsage === 0) {
        logger.info(`No sales data for ${sku}, skipping ROP calculation`);
        return null;
      }

      // Step 3: Calculate Lead Time Demand
      // Formula: Average Lead Time × Average Daily Usage
      const leadTimeDemand = avgLeadTimeDays * averageDailyUsage;

      // Step 4: Calculate Safety Stock
      // Formula: (Max Lead Time × Max Daily Usage) - Lead Time Demand
      const safetyStock =
        maxLeadTimeDays * maximumDailyUsage - leadTimeDemand;

      // Step 5: Calculate ROP
      // Formula: Safety Stock + Lead Time Demand
      const rop = safetyStock + leadTimeDemand;

      // Get current stock and pending quantities
      const currentStock = await this.getCurrentStock(productId, variantKey);
      const pendingQuantity = await this.getPendingQuantity(sku);
      const yetToBeReceived = await this.getYetToBeReceived(sku);

      // Step 6: Calculate Estimated Quantity
      // Formula: ROP + Lead Time Demand - Current Stock - Yet to Be Received
      const estimatedQuantity =
        rop + leadTimeDemand - currentStock - yetToBeReceived;

      // Step 7: Calculate To Order Quantity
      // If estimated is positive and current stock is below ROP, we need to order
      const toOrderQuantity = Math.max(0, estimatedQuantity);

      return {
        productId,
        variantKey,
        sku,
        productName: product.title || "",
        variantCombination: variant.combination || variantKey,
        currentStock,
        pendingQuantity,
        yetToBeReceived,
        averageDailyUsage: Math.round(averageDailyUsage * 100) / 100,
        maximumDailyUsage: Math.round(maximumDailyUsage * 100) / 100,
        leadTimeDemand: Math.round(leadTimeDemand),
        safetyStock: Math.round(safetyStock),
        rop: Math.round(rop),
        estimatedQuantity: Math.round(estimatedQuantity),
        toOrderQuantity: Math.round(toOrderQuantity),
        avgLeadTimeDays,
        maxLeadTimeDays,
      };
    } catch (error) {
      logger.error("Error calculating ROP:", error);
      return null;
    }
  }

  /**
   * Calculate ROP for all product variants
   */
  async calculateROPForAllProducts(): Promise<ROPCalculationResult[]> {
    try {
      logger.info("Starting ROP calculation for all products");

      const products = await Product.find({ isDeleted: { $ne: true } });
      const results: ROPCalculationResult[] = [];

      for (const product of products) {
        if (!product.variantConfigurations) continue;

        const variantEntries = Array.from(
          product.variantConfigurations.entries()
        );

        for (const [variantKey, variant] of variantEntries) {
          const sku = variant.inventory?.sku;
          if (!sku) continue;

          const ropData = await this.calculateROPForVariant(
            product._id.toString(),
            variantKey,
            sku
          );

          if (ropData) {
            results.push(ropData);
          }
        }
      }

      logger.info(`ROP calculation completed for ${results.length} variants`);
      return results;
    } catch (error) {
      logger.error("Error calculating ROP for all products:", error);
      throw error;
    }
  }

  /**
   * Get products that need reordering (current stock <= ROP)
   */
  async getProductsToOrder(): Promise<ROPCalculationResult[]> {
    try {
      const allROPData = await this.calculateROPForAllProducts();

      // Filter products where current stock is at or below ROP and toOrder > 0
      const productsToOrder = allROPData.filter(
        (item) => item.currentStock <= item.rop && item.toOrderQuantity > 0
      );

      // Save to ROPOrder collection for manual adjustments
      for (const item of productsToOrder) {
        await ROPOrder.findOneAndUpdate(
          {
            productId: item.productId,
            variantKey: item.variantKey,
            status: { $in: ["pending", "adjusted"] },
          },
          {
            ...item,
            suggestedQuantity: item.toOrderQuantity,
            toOrderQuantity: item.toOrderQuantity,
            lastCalculatedAt: new Date(),
            status: "pending",
          },
          { upsert: true, new: true }
        );
      }

      logger.info(
        `Found ${productsToOrder.length} products that need reordering`
      );
      return productsToOrder;
    } catch (error) {
      logger.error("Error getting products to order:", error);
      throw error;
    }
  }

  /**
   * Update manual adjustment for a ROP order
   */
  async updateROPOrderQuantity(
    ropOrderId: string,
    adjustedQuantity: number
  ): Promise<any> {
    try {
      const ropOrder = await ROPOrder.findByIdAndUpdate(
        ropOrderId,
        {
          adjustedQuantity,
          toOrderQuantity: adjustedQuantity,
          status: "adjusted",
        },
        { new: true }
      );

      if (!ropOrder) {
        throw new Error("ROP order not found");
      }

      logger.info(
        `Updated ROP order ${ropOrderId} quantity to ${adjustedQuantity}`
      );
      return ropOrder;
    } catch (error) {
      logger.error("Error updating ROP order quantity:", error);
      throw error;
    }
  }

  /**
   * Update vendor split allocation
   */
  async updateVendorSplit(
    ropOrderId: string,
    vendorSplits: Array<{
      vendorId: string;
      vendorName: string;
      quantity: number;
      rate: number;
    }>
  ): Promise<any> {
    try {
      // Calculate amounts for each split
      const splitsWithAmount = vendorSplits.map((split) => ({
        ...split,
        amount: split.quantity * split.rate,
      }));

      const ropOrder = await ROPOrder.findByIdAndUpdate(
        ropOrderId,
        {
          vendorSplits: splitsWithAmount,
          status: "adjusted",
        },
        { new: true }
      );

      if (!ropOrder) {
        throw new Error("ROP order not found");
      }

      logger.info(`Updated vendor splits for ROP order ${ropOrderId}`);
      return ropOrder;
    } catch (error) {
      logger.error("Error updating vendor split:", error);
      throw error;
    }
  }

  /**
   * Create Purchase Orders from selected ROP items
   */
  async createPOsFromROPItems(ropOrderIds: string[]): Promise<any[]> {
    try {
      const ropOrders = await ROPOrder.find({
        _id: { $in: ropOrderIds },
        status: { $in: ["pending", "adjusted"] },
      });

      if (ropOrders.length === 0) {
        throw new Error("No valid ROP orders found");
      }

      // Group items by vendor
      const groupedByVendor: { [vendorId: string]: any[] } = {};

      for (const ropOrder of ropOrders) {
        if (ropOrder.vendorSplits && ropOrder.vendorSplits.length > 0) {
          // Handle vendor splits
          for (const split of ropOrder.vendorSplits) {
            if (!groupedByVendor[split.vendorId]) {
              groupedByVendor[split.vendorId] = [];
            }
            groupedByVendor[split.vendorId].push({
              ropOrder,
              quantity: split.quantity,
              rate: split.rate,
              vendorName: split.vendorName,
            });
          }
        } else if (ropOrder.primaryVendor) {
          // Handle primary vendor
          const vendorId = ropOrder.primaryVendor.vendorId;
          if (!groupedByVendor[vendorId]) {
            groupedByVendor[vendorId] = [];
          }
          groupedByVendor[vendorId].push({
            ropOrder,
            quantity: ropOrder.toOrderQuantity,
            rate: ropOrder.primaryVendor.rate,
            vendorName: ropOrder.primaryVendor.vendorName,
          });
        }
      }

      const createdPOs = [];

      // Create one PO per vendor
      for (const [vendorId, items] of Object.entries(groupedByVendor)) {
        const vendorName = items[0].vendorName;

        const lineItems = items.map((item) => ({
          item_id: item.ropOrder.sku,
          line_item_id: `li_${Date.now()}${Math.random()
            .toString(36)
            .substr(2, 9)}`,
          name: `${item.ropOrder.productName} - ${item.ropOrder.variantCombination}`,
          rate: item.rate || 0,
          quantity: item.quantity,
          item_total: (item.rate || 0) * item.quantity,
        }));

        const total = lineItems.reduce((sum, item) => sum + item.item_total, 0);

        const poData = {
          purchaseorder_id: `po_rop_${Date.now()}_${Math.random()
            .toString(36)
            .substr(2, 9)}`,
          purchaseorder_number: `PO-ROP-${Date.now()}`,
          vendor_id: vendorId,
          vendor_name: vendorName,
          reference_number: `ROP-${new Date().toISOString().split("T")[0]}`,
          date: new Date().toISOString().split("T")[0],
          status: "draft",
          line_items: lineItems,
          sub_total: total,
          total,
          currency_code: "INR",
          currency_symbol: "₹",
          created_time: new Date().toISOString(),
          last_modified_time: new Date().toISOString(),
        };

        const createdPO = await PurchaseOrder.create(poData);
        createdPOs.push(createdPO);

        // Mark ROP orders as ordered
        const ropOrderIds = items.map((item) =>
          item.ropOrder._id.toString()
        );
        await ROPOrder.updateMany(
          { _id: { $in: ropOrderIds } },
          {
            status: "ordered",
            orderCreatedAt: new Date(),
          }
        );

        logger.info(
          `Created PO ${poData.purchaseorder_number} for vendor ${vendorName} with ${lineItems.length} items`
        );
      }

      return createdPOs;
    } catch (error) {
      logger.error("Error creating POs from ROP items:", error);
      throw error;
    }
  }

  /**
   * Get all pending ROP orders (items that need ordering)
   */
  async getPendingROPOrders(
    page: number = 1,
    limit: number = 50
  ): Promise<{
    data: any[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    try {
      const skip = (page - 1) * limit;

      const [ropOrders, total] = await Promise.all([
        ROPOrder.find({ status: { $in: ["pending", "adjusted"] } })
          .sort({ estimatedQuantity: -1 })
          .skip(skip)
          .limit(limit),
        ROPOrder.countDocuments({ status: { $in: ["pending", "adjusted"] } }),
      ]);

      return {
        data: ropOrders,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      };
    } catch (error) {
      logger.error("Error getting pending ROP orders:", error);
      throw error;
    }
  }

  /**
   * Record sales data (to be called when orders are created/fulfilled)
   */
  async recordSalesData(
    sku: string,
    productId: string,
    variantKey: string,
    quantity: number,
    date: Date = new Date(),
    source: "order" | "production" | "manual_adjustment" = "order",
    orderId?: string
  ): Promise<void> {
    try {
      await SalesHistory.create({
        productId,
        variantKey,
        sku,
        date,
        quantitySold: source === "order" ? quantity : 0,
        quantityConsumed: source === "production" ? quantity : 0,
        source,
        orderId,
      });

      logger.info(`Recorded sales data for ${sku}: ${quantity} units`);
    } catch (error) {
      logger.error("Error recording sales data:", error);
      throw error;
    }
  }
}

