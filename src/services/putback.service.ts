import mongoose from "mongoose";
import { logger } from "../winston";
import Surplus from "../models/surplus.model";
import Picking from "../models/picking.model";
import Stock from "../models/stock.model";
import PutbackLog from "../models/putbackLog.model";

export class PutbackService {
  /**
   * Get list of batches with pending putbacks
   * Groups by pickingId and aggregates total quantities
   * @returns List of batches with pending putbacks
   */
  async getPendingPutbackBatches(page = 1, limit = 10, search?: string) {
    try {
      const skip = (page - 1) * limit;

      // Build match stage with optional search filter
      const matchStage: any = {
        status: "PENDING_PUTBACK",
        isDeleted: false,
      };

      // Create aggregation pipeline for counting total batches
      const countPipeline = [
        // Filter surplus records with pending putback status
        { $match: matchStage },

        // Group by pickingId to count unique pickings
        { $group: { _id: "$pickingId" } },

        // Count the number of unique pickings
        { $count: "total" },
      ];

      // Create main aggregation pipeline
      const aggregationPipeline: any[] = [
        // Filter surplus records with pending putback status
        { $match: matchStage },

        // Group by pickingId to calculate totals and collect item data
        {
          $group: {
            _id: "$pickingId",
            totalSurplusItems: { $sum: "$quantity" },
            itemsToPutback: { $sum: "$quantity" },
            alreadyPutback: { $sum: 0 }, // Will be updated later for putback records
            createdAt: { $first: "$createdAt" },
            date: { $first: "$createdAt" },
            productIds: { $addToSet: "$productId" },
          },
        },

        // Lookup picking information to get batch details
        {
          $lookup: {
            from: "pickings",
            let: { pickingId: { $toString: "$_id" } },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: [{ $toString: "$_id" }, "$$pickingId"],
                  },
                  isDeleted: false,
                },
              },
            ],
            as: "picking",
          },
        },

        // Unwind the picking array to get a flat structure
        { $unwind: { path: "$picking", preserveNullAndEmptyArrays: true } },

        // Get the count of items that have been put back
        {
          $lookup: {
            from: "surpluses",
            let: { pickingId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$pickingId", "$$pickingId"] },
                      { $eq: ["$status", "PUTBACK_COMPLETE"] },
                    ],
                  },
                },
              },
              { $group: { _id: null, putbackCount: { $sum: "$quantity" } } },
            ],
            as: "putbackItems",
          },
        },

        // Unwind putbackItems if any exist
        {
          $unwind: { path: "$putbackItems", preserveNullAndEmptyArrays: true },
        },

        // Project the final fields
        {
          $project: {
            _id: 0,
            pickingId: "$_id",
            batchId: { $ifNull: ["$picking.batchId", "-"] },
            batchName: { $ifNull: ["$picking.batchName", "-"] },
            date: { $ifNull: ["$picking.date", "$date"] },
            totalSurplusItems: 1,
            itemsToPutback: 1,
            alreadyPutback: { $ifNull: ["$putbackItems.putbackCount", 0] },
            createdAt: 1,
            updatedAt: { $ifNull: ["$picking.updatedAt", "$createdAt"] },
            // Debug field to check if picking was found - use $cond and check if picking._id exists
            pickingFound: {
              $cond: { if: "$picking._id", then: true, else: false },
            },
          },
        },
      ];

      // Add search filter if provided
      if (search) {
        // Add a $match stage after the lookup to filter by batch name
        aggregationPipeline.push({
          $match: {
            $or: [
              { batchName: { $regex: search, $options: "i" } },
              { batchId: { $regex: search, $options: "i" } },
            ],
          },
        });
      }

      // Add sorting, skip and limit
      aggregationPipeline.push(
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit }
      );

      // Execute aggregation
      const [countResult, batches] = await Promise.all([
        Surplus.aggregate(countPipeline),
        Surplus.aggregate(aggregationPipeline),
      ]);

      // Extract total count, default to 0 if no results
      const total = countResult.length > 0 ? countResult[0].total : 0;

      logger.info("Fetched pending putback batches successfully", {
        records: batches.length,
        total,
        page,
        limit,
      });

      return {
        batches,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error("Error fetching pending putback batches:", error);
      throw error;
    }
  }

  /**
   * Get putback details for a specific picking ID
   * @param pickingId The picking ID to fetch putback details for
   * @returns Detailed information about items pending putback and already put back
   */
  async getPutbackDetailsByPickingId(pickingId: string) {
    try {
      // Validate pickingId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(pickingId)) {
        throw new Error("Invalid picking ID format");
      }

      // Get picking details for batch info and overall context
      const picking = await Picking.findById(pickingId);
      if (!picking) {
        throw new Error("Picking record not found");
      }

      // Get all pickingActions for this picking - these will have the definitive bin information
      const pickingActions = await mongoose
        .model("PickingAction")
        .find({
          pickingId: new mongoose.Types.ObjectId(pickingId),
          isDeleted: false,
        })
        .lean();

      // Create a map of picking actions by product for quick lookup
      const pickingActionsByProduct = new Map();
      pickingActions.forEach((action) => {
        const key = `${action.productId}-${action.sku || "Default"}`;
        if (!pickingActionsByProduct.has(key)) {
          pickingActionsByProduct.set(key, action);
        }
      });

      // Get pending putback items
      const pendingItems = await Surplus.aggregate([
        {
          $match: {
            pickingId: pickingId,
            status: "PENDING_PUTBACK",
            isDeleted: false,
          },
        },
        // Group by product to aggregate quantities
        {
          $group: {
            _id: {
              productId: "$productId",
              variantId: "$variant",
              sku: "$sku",
            },
            productId: { $first: "$productId" },
            productName: { $first: "$productName" },
            sku: { $first: "$sku" },
            variantId: { $first: "$variant" },
            // Total surplus quantity for this product
            surplusQty: { $sum: "$quantity" },
            items: { $push: "$$ROOT" },
            // Include targetBinId if available (from surplus records)
            targetBinId: { $first: "$targetBinId" },
            // Track reasons and order sources for better context
            reasons: { $addToSet: "$reason" },
            sourceOrderIds: { $addToSet: "$sourceOrderId" },
            // Keep track of creation dates
            firstCreatedAt: { $min: "$createdAt" },
          },
        },
        // Add lookup to Bin collection to get bin names from targetBinId
        {
          $lookup: {
            from: "bins",
            let: { binId: "$targetBinId" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$_id", { $toObjectId: "$$binId" }] },
                      { $eq: ["$isDeleted", false] },
                    ],
                  },
                },
              },
            ],
            as: "bins",
          },
        },
        {
          $unwind: {
            path: "$bins",
            preserveNullAndEmptyArrays: true,
          },
        },
        // Project to include all the enriched information
        {
          $project: {
            _id: 1,
            productId: 1,
            productName: 1,
            sku: 1,
            variantId: 1,
            surplusQty: 1,
            items: 1,
            targetBinId: 1,
            reasons: 1,
            sourceOrderIds: 1,
            createdAt: "$firstCreatedAt",
            // Use bin name if available
            binName: { $ifNull: ["$bins.name", null] },
            binLocation: { $ifNull: ["$bins.location", null] },
          },
        },
      ]);

      // Get completed putbacks
      const completedItems = await Surplus.aggregate([
        {
          $match: {
            pickingId: pickingId,
            status: "PUTBACK_COMPLETE", // Or "PUTBACK_DONE" - use consistent status
            isDeleted: false,
          },
        },
        {
          $group: {
            _id: {
              productId: "$productId",
              variantId: "$variant",
              sku: "$sku",
            },
            productId: { $first: "$productId" },
            sku: { $first: "$sku" },
            variantId: { $first: "$variant" },
            putbackQty: { $sum: "$quantity" },
            // Track which bins items were putback to
            putbackBins: { $addToSet: "$binId" },
            // Track when putbacks happened
            lastPutbackAt: { $max: "$putbackedAt" },
          },
        },
      ]);

      // Create a map of completed putback quantities
      const putbackData = new Map();
      completedItems.forEach((item) => {
        const key = `${item.productId}-${item.sku || "Default"}-${
          item.variantId
        }`;
        putbackData.set(key, {
          putbackQty: item.putbackQty,
          putbackBins: item.putbackBins,
          lastPutbackAt: item.lastPutbackAt,
        });
      });

      // Build the final result structure with enriched data
      const items = pendingItems.map((item) => {
        const key = `${item.productId}-${item.sku || "Default"}-${
          item.variantId
        }`;
        const pickingKey = `${item.productId}-${item.sku || "Default"}`;
        const putbackInfo = putbackData.get(key) || {
          putbackQty: 0,
          putbackBins: [],
          lastPutbackAt: null,
        };
        const pickingAction = pickingActionsByProduct.get(pickingKey);

        // Determine the bin information from either picking action or surplus records
        let binId = null;
        let binName = null;
        let binLocation = null;

        // First try to get from pickingAction (most reliable)
        if (pickingAction && pickingAction.binPickedFrom) {
          binId = pickingAction.binPickedFrom;
          binLocation = pickingAction.binLocation || null;
          binName = pickingAction.binName || item.binName; // Use binName from picking action if available
        }
        // Fall back to targetBinId from surplus records
        else if (item.targetBinId) {
          binId = item.targetBinId;
          binName = item.binName;
          binLocation = item.binLocation;
        }

        // If we only have binId but no name, the name will be populated by frontend (fetching from Bin API)

        return {
          _id: item.items[0]._id, // Use the first item's ID as reference
          pickingId,
          batchId: picking.batchId,
          batchName: picking.batchName,
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          variantId: item.variantId,
          surplusQty: item.surplusQty,
          putbackQty: putbackInfo.putbackQty,
          pendingQty: item.surplusQty - putbackInfo.putbackQty,
          // Enhanced bin information
          binId: binId,
          binName: binName,
          binLocation: binLocation,
          // Additional context fields
          reasons: item.reasons,
          sourceOrderIds: item.sourceOrderIds,
          putbackBins: putbackInfo.putbackBins || [],
          lastPutbackAt: putbackInfo.lastPutbackAt,
          // Include the individual surplus records for reference
          surplusItems: item.items.map((surplusItem: any) => ({
            _id: surplusItem._id,
            quantity: surplusItem.quantity,
            reason: surplusItem.reason,
            sourceOrderId: surplusItem.sourceOrderId,
            targetBinId: surplusItem.targetBinId,
            createdAt: surplusItem.createdAt,
          })),
        };
      });

      logger.info(
        `Successfully fetched putback details for picking ${pickingId}`,
        {
          itemCount: items.length,
          batchId: picking.batchId,
          batchName: picking.batchName,
        }
      );

      return {
        pickingId,
        batchId: picking.batchId,
        batchName: picking.batchName,
        pickingDate: picking.date,
        pickingStatus: picking.status,
        isPartialFulfillment: picking.partialFulfillment || false,
        items,
        totalPending: items.reduce((sum, item) => sum + item.pendingQty, 0),
        totalPutback: items.reduce((sum, item) => sum + item.putbackQty, 0),
      };
    } catch (error) {
      logger.error(
        `Error fetching putback details for picking ${pickingId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Perform putback operation for items in a picking
   * @param pickingId The picking ID associated with the surplus
   * @param items Array of items to putback (productId, binId, quantity)
   * @param userId User performing the putback operation
   */
  async performPutback(
    pickingId: string,
    items: Array<{
      productId: string;
      binId: string;
      quantity: number;
      surplusId?: string;
    }>,
    userId: string
  ) {
    // Start MongoDB session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate pickingId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(pickingId)) {
        throw { status: 400, message: "Invalid picking ID format" };
      }

      // Find the picking to get batchId
      const picking = await Picking.findById(pickingId).session(session);
      if (!picking) {
        throw { status: 404, message: "Picking record not found" };
      }

      const processedItems = [];

      // Process each item for putback
      for (const item of items) {
        const { productId, binId, quantity, surplusId } = item;

        // Validate required fields
        if (!productId || !binId || !quantity) {
          throw {
            status: 400,
            message: "Each item must include productId, binId, and quantity",
          };
        }

        let surplusRecord;

        // If surplusId is provided, use it to find the record
        if (surplusId) {
          surplusRecord = await Surplus.findOne({
            _id: surplusId,
            status: "PENDING_PUTBACK",
          }).session(session);
        } else {
          // Otherwise find by product and picking
          surplusRecord = await Surplus.findOne({
            pickingId: new mongoose.Types.ObjectId(pickingId),
            productId: new mongoose.Types.ObjectId(productId),
            status: "PENDING_PUTBACK",
            quantity: quantity, // Ensure quantity matches exactly
          }).session(session);
        }

        // Validate surplus record exists and quantity matches
        if (!surplusRecord) {
          throw {
            status: 404,
            message: `Surplus record not found for product ${productId} with quantity ${quantity}`,
          };
        }

        if (surplusRecord.quantity !== quantity) {
          throw {
            status: 400,
            message: `Quantity mismatch. Surplus record has ${surplusRecord.quantity} but ${quantity} was provided.`,
          };
        }

        // Update stock in the specified bin
        const stockUpdateResult = await Stock.updateOne(
          {
            productId: new mongoose.Types.ObjectId(productId),
            binNumber: new mongoose.Types.ObjectId(binId),
          },
          {
            $inc: { quantity: quantity },
            $set: { updatedBy: userId },
          },
          { upsert: true, session }
        );

        // Update the surplus record status
        await Surplus.updateOne(
          { _id: surplusRecord._id },
          {
            $set: {
              status: "PUTBACK_DONE",
              putbackedAt: new Date(),
              updatedBy: userId,
              targetBinId: new mongoose.Types.ObjectId(binId),
            },
          },
          { session }
        );

        // Create PutbackLog entry
        const putbackLog = new PutbackLog({
          pickingId: new mongoose.Types.ObjectId(pickingId),
          batchId: picking.batchId,
          productId: new mongoose.Types.ObjectId(productId),
          binId: new mongoose.Types.ObjectId(binId),
          quantity: quantity,
          timestamp: new Date(),
          performedBy: userId,
          surplusId: surplusRecord._id,
        });

        await putbackLog.save({ session });

        processedItems.push({
          productId,
          binId,
          quantity,
          surplusId: surplusRecord._id,
        });
      }

      // Commit the transaction
      await session.commitTransaction();

      return {
        processedCount: processedItems.length,
        items: processedItems,
      };
    } catch (error) {
      // Abort transaction on error
      await session.abortTransaction();
      logger.error(`Error performing putback for picking ${pickingId}:`, error);
      throw error;
    } finally {
      // End the session
      session.endSession();
    }
  }
}
