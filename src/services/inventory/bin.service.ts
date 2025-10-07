import mongoose from "mongoose";
import Bin, { IBin } from "../../models/bin.model";
import Stock from "../../models/stock.model";
import { eventBus } from "../../eventBus";
import { logger } from "../../winston";
import { log } from "console";

/**
 * Service to handle inventory bin operations
 */
export class BinService {
  /**
   * Creates a new inventory bin
   * @param binData - Data for creating the bin
   * @returns The created bin document
   */
  static async create(binData: Partial<IBin>): Promise<IBin> {
    this.validateBinData(binData);

    // Check for duplicate names
    const existingBin = await Bin.findOne({ name: binData.name });
    if (existingBin) {
      throw new Error(`Bin with name "${binData.name}" already exists`);
    }

    const bin = await Bin.create(binData);

    // Emit event for bin creation
    eventBus.emit("bin.created", { binId: bin._id });

    return bin;
  }

  /**
   * Retrieves a paginated list of bins
   * @param page - Page number (1-based)
   * @param limit - Items per page
   * @param filter - Optional filter criteria
   * @returns Paginated bins with metadata
   */
  static async getAll(
    page: number = 1,
    limit: number = 10,
    filter: Record<string, any> = {}
  ): Promise<{
    data: IBin[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      Bin.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).exec(),
      Bin.countDocuments(filter).exec(),
    ]);

    return {
      data,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Retrieves all bins without pagination
   * @returns Array of all bins
   */
  static async getAllNoPagination(): Promise<IBin[]> {
    return Bin.find().sort({ name: 1 }).exec();
  }

  /**
   * Retrieves a bin by its ID
   * @param id - Bin ID
   * @returns Bin document or null if not found
   */
  static async getById(id: string): Promise<IBin | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid bin ID format");
    }

    return Bin.findById(id);
  }

  /**
   * Updates an existing bin
   * @param id - Bin ID
   * @param updateData - Data to update
   * @returns Updated bin document
   */
  static async update(
    id: string,
    updateData: Partial<IBin>
  ): Promise<IBin | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid bin ID format");
    }

    // Check if bin exists
    const bin = await Bin.findById(id);
    if (!bin) {
      throw new Error("Bin not found");
    }

    // Check for name uniqueness if name is being updated
    if (updateData.name && updateData.name !== bin.name) {
      const duplicateBin = await Bin.findOne({
        name: updateData.name,
        _id: { $ne: id }, // Exclude current bin
      });

      if (duplicateBin) {
        throw new Error(`Bin with name "${updateData.name}" already exists`);
      }
    }

    const updatedBin = await Bin.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    });

    // Emit update event
    if (updatedBin) {
      eventBus.emit("bin.updated", {
        binId: updatedBin._id,
        updates: updateData,
      });
    }

    return updatedBin;
  }

  /**
   * Deletes a bin
   * @param id - Bin ID
   * @returns true if deleted, false if not found
   */
  static async delete(id: string): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid bin ID format");
    }

    // Check if this bin can be safely deleted
    // You might want to add checks here for items in the bin

    const result = await Bin.findByIdAndDelete(id);

    if (result) {
      // Emit delete event
      eventBus.emit("bin.deleted", { binId: id });
      return true;
    }

    return false;
  }

  /**
   * Searches bins by name or category
   * @param query - Search query
   * @param page - Page number
   * @param limit - Items per page
   * @returns Matching bins with pagination
   */
  static async search(
    query: string,
    page: number = 1,
    limit: number = 10
  ): Promise<{
    data: IBin[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const searchRegex = new RegExp(query, "i");
    const filter = {
      $or: [{ name: searchRegex }, { category: searchRegex }],
    };

    return this.getAll(page, limit, filter);
  }

  /**
   * Find bins that contain a specific product
   * @param productId - ID of the product to search for
   * @returns Array of bins containing the product with stock information
   */
  static async findBinsByProductId(
    productId: string
  ): Promise<Array<IBin & { stockQty: number }>> {
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      throw new Error("Invalid product ID format");
    }

    logger.info(`Finding bins for product ID: ${productId.trim()}`);
    // Find stock entries for this product
    const stockEntries = await Stock.find({
      productId: productId.trim(),
      isDeleted: false,
      qty: { $gt: 0 }, // Only bins with positive quantity
    }).lean();

    if (!stockEntries.length) {
      logger.info(`No stock found for product ID: ${productId.trim()}`);
      return []; // No stock found for this product
    }

    // Extract bin IDs from stock entries directly in the loop
    const binIds: string[] = [];

    for (const entry of stockEntries) {
      if (entry.binNumber) {
        binIds.push(entry.binNumber);
        logger.info(
          `Found stock entry with bin ID: ${entry.binNumber}, quantity: ${entry.qty}`
        );
      } else {
        logger.warn(
          `Found stock entry without bin ID, quantity: ${entry.qty}, stockId: ${entry._id}`
        );
      }
    }

    logger.info(
      `Found ${binIds.length} bin IDs from ${
        stockEntries.length
      } stock entries for product ID: ${productId.trim()}`
    );

    if (binIds.length === 0) {
      logger.warn(
        `No valid bin IDs found in stock entries for product: ${productId.trim()}`
      );
      return [];
    }

    // Find the corresponding bins by ID instead of name
    const bins = await Bin.find({
      _id: { $in: binIds },
    }).lean();

    logger.info(
      `Found ${bins.length} bins for product ID: ${productId.trim()}`
    );

    // Create a map of bin IDs to stock quantities
    const stockMap: Record<string, number> = {};
    stockEntries.forEach((entry) => {
      stockMap[entry.binNumber] = entry.qty;
    });

    // Enrich bin data with stock quantities
    const enrichedBins = bins.map(
      (bin) =>
        ({
          ...bin,
          stockQty: stockMap[bin._id.toString()] || 0,
          binId: bin._id.toString(),
        } as unknown as IBin & { stockQty: number })
    );

    // Sort bins by those with highest stock first
    return enrichedBins.sort((a, b) => b.stockQty - a.stockQty);
  }

  /**
   * Validates bin data
   * @param binData - Data to validate
   */
  private static validateBinData(binData: Partial<IBin>): void {
    if (
      !binData.name ||
      typeof binData.name !== "string" ||
      !binData.name.trim()
    ) {
      throw new Error("Bin name is required");
    }

    if (
      !binData.category ||
      typeof binData.category !== "string" ||
      !binData.category.trim()
    ) {
      throw new Error("Bin category is required");
    }
  }
}
