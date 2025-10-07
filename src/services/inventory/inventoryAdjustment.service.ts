import mongoose from "mongoose";
import { logger } from "../../winston";
import Stock from "../../models/stock.model";
import Bin from "../../models/bin.model";
import InventoryAdjustment from "../../models/inventoryAdjustment.model";
import Product from "../../models/productItem.model";
import {
  StockAdjustmentItemDto,
  CycleCountConfirmItemDto,
  BinDto,
  StockItemDto,
  CycleCountStockItemDto,
  InventoryAdjustmentDto,
  PaginatedResponse,
  PaginatedAdjustmentHistory,
} from "../../types/inventoryAdjustmentType";

export class InventoryAdjustmentService {
  /**
   * Get all available bins
   * @returns List of available bins
   */
  async getAllBins(): Promise<BinDto[]> {
    try {
      const bins = await Bin.find({ isDeleted: false }).lean();
      return bins.map((bin) => ({
        id: bin._id.toString(),
        name: bin.name,
        category: bin.category,
      }));
    } catch (error) {
      logger.error("Error fetching bins:", error);
      throw error;
    }
  }

  /**
   * Get stock entries for selected bins
   * @param binIds - Array of bin IDs
   * @param page - Page number for pagination
   * @param limit - Number of items per page
   * @returns Paginated stock entries
   */
  async getStockByBins(
    binIds: string[] = [],
    page: number = 1,
    limit: number = 20
  ): Promise<PaginatedResponse<StockItemDto>> {
    try {
      const query: any = { isDeleted: false };

      if (binIds.length > 0) {
        query.binNumber = { $in: binIds };
      }

      const skip = (page - 1) * limit;

      // Get stock entries
      const [stocks, total] = await Promise.all([
        Stock.find(query)
          .sort({ lastUpdatedAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Stock.countDocuments(query),
      ]);

      // Extract product IDs
      const productIds = [...new Set(stocks.map((stock) => stock.productId))];

      // Get product details
      const products = await Product.find({
        _id: { $in: productIds },
      }).lean();

      // Create product lookup map
      const productMap = new Map(
        products.map((product) => [product._id.toString(), product])
      );

      // Enrich stock items with product details
      const enrichedStocks = stocks.map((stock) => {
        const product = productMap.get(stock.productId.toString());
        return {
          id: stock._id.toString(),
          productId: stock.productId,
          productName: product ? product.name : "Unknown Product",
          productSku: product ? product.sku : "N/A",
          binNumber: stock.binNumber,
          binName: stock.binName,
          qty: stock.qty,
        };
      });

      return {
        data: enrichedStocks,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching stock by bins:", error);
      throw error;
    }
  }

  /**
   * Adjust stock quantities and create adjustment records
   * @param items - Stock adjustment items
   * @param adjustedBy - User making the adjustments
   * @returns Created adjustment records
   */
  async adjustStock(
    items: StockAdjustmentItemDto[],
    adjustedBy: string
  ): Promise<InventoryAdjustmentDto[]> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const adjustments: InventoryAdjustmentDto[] = [];

      for (const item of items) {
        const { productId, binNumber, newQty, reason } = item;

        // Find the stock record
        const stockRecord = await Stock.findOne({
          productId,
          binNumber,
          isDeleted: false,
        }).session(session);

        if (!stockRecord) {
          throw new Error(
            `Stock record not found for product ${productId} in bin ${binNumber}`
          );
        }

        const oldQty = stockRecord.qty;
        const binName = stockRecord.binName;

        // Only proceed if quantities are different
        if (oldQty !== newQty) {
          // Update stock record
          await Stock.updateOne(
            { _id: stockRecord._id },
            {
              $set: {
                qty: newQty,
                lastUpdatedAt: new Date(),
                updatedBy: adjustedBy,
              },
            }
          ).session(session);

          // Create adjustment record
          const adjustment = new InventoryAdjustment({
            productId,
            binNumber,
            binName,
            oldQty,
            newQty,
            reason: reason || "Manual adjustment",
            type: "MANUAL",
            adjustedBy,
            adjustedAt: new Date(),
          });

          await adjustment.save({ session });

          // Get product details for response
          const product = await Product.findOne({
            _id: productId,
            isDeleted: false,
          })
            .lean()
            .session(session);

          adjustments.push({
            id: adjustment.id.toString(),
            productId,
            productName: product ? product.name : "Unknown Product",
            productSku: product ? product.sku : "N/A",
            binNumber,
            binName,
            oldQty,
            newQty,
            reason: adjustment.reason,
            type: "MANUAL",
            adjustedBy,
            adjustedAt: adjustment.adjustedAt,
          });

          logger.info(
            `Adjusted stock for product ${productId} in bin ${binName}: ${oldQty} => ${newQty}`
          );
        }
      }

      await session.commitTransaction();
      session.endSession();

      return adjustments;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      logger.error("Error adjusting stock:", error);
      throw error;
    }
  }

  /**
   * Get random stock entries for cycle count
   * @param count - Number of entries to return
   * @returns Random stock entries
   */
  async getCycleCountSamples(
    count: number = 10
  ): Promise<CycleCountStockItemDto[]> {
    try {
      // Count total stock entries
      const totalStockEntries = await Stock.countDocuments({
        isDeleted: false,
      });

      // If count is more than total entries, adjust
      const sampleSize = Math.min(count, totalStockEntries);

      // Get random stock entries
      // Using aggregate with $sample for truly random selection
      const stocks = await Stock.aggregate([
        { $match: { isDeleted: false } },
        { $sample: { size: sampleSize } },
      ]);

      // Get product details
      const productIds = [...new Set(stocks.map((stock) => stock.productId))];
      const products = await Product.find({
        _id: { $in: productIds },
      }).lean();

      // Create product lookup map
      const productMap = new Map(
        products.map((product) => [product._id.toString(), product])
      );

      logger.info(
        "Product map for cycle count samples:",
        Array.from(productMap.entries()).map(([id, product]) => ({
          id,
          name: product.name,
          sku: product.sku,
        }))
      );

      // Enrich stock entries
      return stocks.map((stock) => {
        const product = productMap.get(stock.productId);
        return {
          id: stock._id.toString(),
          productId: stock.productId,
          productName: product ? product.name : "Unknown Product",
          productSku: product ? product.sku : "N/A",
          binNumber: stock.binNumber,
          binName: stock.binName,
          qty: stock.qty,
        };
      });
    } catch (error) {
      logger.error("Error getting cycle count samples:", error);
      throw error;
    }
  }

  /**
   * Confirm cycle count adjustments
   * @param items - Cycle count confirmation items
   * @param adjustedBy - User confirming the adjustments
   * @returns Created adjustment records
   */
  async confirmCycleCount(
    items: CycleCountConfirmItemDto[],
    adjustedBy: string
  ): Promise<InventoryAdjustmentDto[]> {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const adjustments: InventoryAdjustmentDto[] = [];

      for (const item of items) {
        const { stockId, productId, binNumber, currentQty, newQty, reason } =
          item;

        // Only process if quantities are different
        if (currentQty !== newQty) {
          // Find the stock record
          const stockRecord = await Stock.findById(stockId).session(session);

          if (!stockRecord) {
            throw new Error(`Stock record ${stockId} not found`);
          }

          // Verify the current quantity matches
          if (stockRecord.qty !== currentQty) {
            throw new Error(
              `Stock quantity mismatch for ${stockId}: expected ${currentQty}, found ${stockRecord.qty}`
            );
          }

          const binName = stockRecord.binName;

          // Update stock record
          await Stock.updateOne(
            { _id: stockId },
            {
              $set: {
                qty: newQty,
                lastUpdatedAt: new Date(),
                updatedBy: adjustedBy,
              },
            }
          ).session(session);

          // Create adjustment record
          const adjustment = new InventoryAdjustment({
            productId,
            binNumber,
            binName,
            oldQty: currentQty,
            newQty,
            reason: reason || "Cycle count adjustment",
            type: "CYCLE_COUNT",
            adjustedBy,
            adjustedAt: new Date(),
          });

          await adjustment.save({ session });

          // Get product details for response
          const product = await Product.findOne({
            _id: productId,
            isDeleted: false,
          })
            .lean()
            .session(session);

          adjustments.push({
            id: adjustment.id.toString(),
            productId,
            productName: product ? product.name : "Unknown Product",
            productSku: product ? product.sku : "N/A",
            binNumber,
            binName,
            oldQty: currentQty,
            newQty,
            reason: adjustment.reason,
            type: "CYCLE_COUNT",
            adjustedBy,
            adjustedAt: adjustment.adjustedAt,
          });

          logger.info(
            `Cycle count adjustment for product ${productId} in bin ${binName}: ${currentQty} => ${newQty}`
          );
        }
      }

      await session.commitTransaction();
      session.endSession();

      return adjustments;
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      logger.error("Error confirming cycle count:", error);
      throw error;
    }
  }

  /**
   * Get adjustment history with pagination
   * @param page - Page number
   * @param limit - Records per page
   * @param type - Filter by adjustment type
   * @returns Paginated adjustment records
   */
  async getAdjustmentHistory(
    page: number = 1,
    limit: number = 20,
    type?: "MANUAL" | "CYCLE_COUNT"
  ): Promise<PaginatedAdjustmentHistory> {
    try {
      const query: any = { isDeleted: false };

      if (type) {
        query.type = type;
      }

      const skip = (page - 1) * limit;

      const [adjustments, total] = await Promise.all([
        InventoryAdjustment.find(query)
          .sort({ adjustedAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        InventoryAdjustment.countDocuments(query),
      ]);

      // Extract product IDs
      const productIds = [...new Set(adjustments.map((adj) => adj.productId))];

      const simplifiedAdjustments = adjustments.map((adj) => {
        return {
          id: adj._id.toString(),
          createdDate: adj.adjustedAt,
          stockAdjustment: (adj.newQty - adj.oldQty).toString(),
          createdBy: adj.adjustedBy,
          lastUpdated: adj.adjustedAt, // Using adjustedAt as lastUpdated since that's when it was created/modified
        };
      });

      return {
        data: simplifiedAdjustments,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching adjustment history:", error);
      throw error;
    }
  }
}
