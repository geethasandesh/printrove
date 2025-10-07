import mongoose from "mongoose";
import { logger } from "../winston";
import PutAway from "../models/putaway.model";
import Stock from "../models/stock.model";
import Bin from "../models/bin.model";
import Product from "../models/productItem.model"; // Add this import for Product model
import { getNextSequence } from "../utils/sequence.helper";

interface PutAwayLineItem {
  productId: string;
  binId?: string; // Make optional
  binNumber?: string; // Add this field to support both formats
  binName?: string;
  qty: number;
}

interface CreatePutAwayInput {
  referenceNumber: string;
  putawayType: "INCOMING" | "PRODUCTION";
  totalQty: number;
  createdBy: string;
  lineItems: PutAwayLineItem[];
}

export class PutAwayService {
  /**
   * Create a new PutAway record and update stock levels
   * This function handles both the creation of a putaway document and
   * updating or creating corresponding stock records
   *
   * @param input - The put away input data
   * @returns The created PutAway document
   */
  async createPutAwayWithStockUpdate(input: CreatePutAwayInput) {
    // Start a MongoDB session for the transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const { referenceNumber, putawayType, totalQty, createdBy, lineItems } =
        input;

      // Step 1: Extract bin IDs correctly, handling both binId and binNumber fields
      const binIds = lineItems.map((item) => item.binId || item.binNumber);

      if (binIds.some((id) => !id)) {
        throw new Error(
          "All line items must have either binId or binNumber specified"
        );
      }

      const uniqueBinIds = [...new Set(binIds)];

      // Find bins by ID
      const foundBins = await Bin.find({
        _id: { $in: uniqueBinIds },
      }).session(session);

      if (foundBins.length !== uniqueBinIds.length) {
        const foundBinIds = foundBins.map((bin) => bin.id.toString());
        const missingBins = uniqueBinIds.filter(
          (binId) => !foundBinIds.includes(binId)
        );

        // Log more details to help debug
        logger.error(`Looking for bins: ${JSON.stringify(uniqueBinIds)}`);
        logger.error(`Found bins: ${JSON.stringify(foundBinIds)}`);
        logger.error(`Missing bins: ${JSON.stringify(missingBins)}`);

        throw new Error(
          `The following bin IDs do not exist or are deleted: ${missingBins.join(
            ", "
          )}`
        );
      }

      // Create a map of bin IDs to bin names for easier reference
      const binMap = new Map(
        foundBins.map((bin) => [bin.id.toString(), bin.name])
      );

      // Step 2: Generate a unique PutAway ID using sequence helper
      const putAwayId = await getNextSequence("putaway", "PUT");

      // Step 3: Create line items with correct bin information
      const enrichedLineItems = lineItems.map((item) => {
        const binId = item.binId || item.binNumber;
        const binName = binMap.get(binId) || "Unknown Bin";

        return {
          productId: item.productId,
          binNumber: binId, // Store MongoDB ID in binNumber
          binName: binName, // Store display name in binName
          qty: item.qty,
        };
      });

      // Step 4: Create the PutAway document (no changes needed here)
      const putAway = new PutAway({
        putAwayId,
        referenceNumber,
        putawayType,
        totalQty,
        createdBy,
        lineItems: enrichedLineItems,
        createdAt: new Date(),
        isDeleted: false,
      });

      await putAway.save({ session });

      // Step 5: Process each line item to update stock
      for (const item of enrichedLineItems) {
        const { productId, binNumber, binName, qty } = item;

        // Check if a stock entry already exists for this product + bin combination
        const existingStock = await Stock.findOne({
          productId,
          binNumber, // Now binNumber is the MongoDB ID
          isDeleted: false,
        }).session(session);

        if (!existingStock && !binNumber) {
          throw new Error(
            `No stock found for product ${productId} in bin ${binName} (${binNumber})`
          );
        }

        if (existingStock) {
          // Update existing stock record
          await Stock.updateOne(
            { _id: existingStock._id },
            {
              $inc: { qty: qty },
              $set: { lastUpdatedAt: new Date(), updatedBy: createdBy },
            }
          ).session(session);

          logger.info(
            `Updated stock for product ${productId} in bin ${binName} (${binNumber}): +${qty}`
          );
        } else {
          // Create new stock record
          const newStock = new Stock({
            productId,
            binNumber, // MongoDB ID stored in binNumber
            binName, // Display name stored in binName
            qty,
            createdBy,
            updatedBy: createdBy,
            lastUpdatedAt: new Date(),
            isDeleted: false,
          });

          await newStock.save({ session });
          logger.info(
            `Created new stock entry for product ${productId} in bin ${binName} (${binNumber}): ${qty}`
          );
        }
      }

      // Commit the transaction
      await session.commitTransaction();
      session.endSession();

      return putAway;
    } catch (error) {
      // Rollback transaction in case of any errors
      await session.abortTransaction();
      session.endSession();

      logger.error("Error in createPutAwayWithStockUpdate:", error);
      throw error;
    }
  }

  /**
   * Get a PutAway record by ID with populated product details
   * @param id - The PutAway document ID
   * @returns The PutAway document with populated product details or null if not found
   */
  async getPutAwayById(id: string) {
    try {
      // First, fetch the putaway record
      const putAway = await PutAway.findOne({
        _id: id,
        isDeleted: false,
      }).lean();

      if (!putAway) {
        return null;
      }

      // Extract all product IDs from line items
      const productIds = putAway.lineItems.map((item) => item.productId);

      // Fetch all related products in a single query
      const products = await Product.find({
        _id: { $in: productIds },
      }).lean();

      // Create a map for quick lookup
      const productMap = new Map(
        products.map((product) => [product._id.toString(), product])
      );

      // Enrich line items with product details
      const enrichedLineItems = putAway.lineItems.map((item) => {
        const product = productMap.get(item.productId.toString());
        return {
          ...item,
          productName: product ? product.name : "Unknown Product",
          productSku: product ? product.sku : "N/A",
          // Add any other product fields you need
        };
      });

      // Return the enriched putaway record
      return {
        ...putAway,
        lineItems: enrichedLineItems,
      };
    } catch (error) {
      logger.error(`Error fetching putaway with ID ${id}:`, error);
      throw error;
    }
  }

  /**
   * Get PutAway records with pagination and optional filtering
   * @param page - Page number
   * @param limit - Number of records per page
   * @param search - Optional search string for reference number
   * @returns Paginated list of PutAway records
   */
  async getPutAways(page: number = 1, limit: number = 10, search?: string) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { putAwayId: { $regex: search, $options: "i" } },
          { referenceNumber: { $regex: search, $options: "i" } },
        ];
      }

      const skip = (page - 1) * limit;
      const [records, total] = await Promise.all([
        PutAway.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        PutAway.countDocuments(query),
      ]);

      return {
        data: records,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching putaway records:", error);
      throw error;
    }
  }

  /**
   * Soft delete a PutAway record
   * Note: This doesn't affect stock levels as PutAway is just a history record
   * @param id - The PutAway document ID
   * @param userId - User performing the deletion
   * @returns The updated PutAway document
   */
  async deletePutAway(id: string, userId: string) {
    try {
      return await PutAway.findByIdAndUpdate(
        id,
        {
          $set: {
            isDeleted: true,
            updatedBy: userId,
            updatedAt: new Date(),
          },
        },
        { new: true }
      );
    } catch (error) {
      logger.error(`Error deleting putaway with ID ${id}:`, error);
      throw error;
    }
  }
}
