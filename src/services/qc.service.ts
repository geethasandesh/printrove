import mongoose from "mongoose";
import Planning from "../models/planning.model";
import Batch from "../models/batch.model";
import ProductItem from "../models/productItem.model";
import Product from "../models/product.model";
import { logger } from "../winston";
import { s3Service } from "./s3.service";
import { getNextSequence } from "../utils/sequence.helper";
import { KittingService } from "./kitting.service";
import { pragmaService } from "./pragma.service";
import { formatOrderForPragma } from "../utils/pragma.helper";
import Order from "../models/orders.model";
import { AuditHistoryService } from "./audit-history.service";

export class QCService {
  // Initialize the KittingService
  private kittingService: KittingService;
  private auditService: AuditHistoryService;

  constructor() {
    this.kittingService = new KittingService();
    this.auditService = new AuditHistoryService();
  }

  /**
   * Get all planning records with QC status with pagination
   * @param page Current page number (defaults to 1)
   * @param limit Number of records per page (defaults to 10)
   * @param search Optional search query for filtering records
   * @returns Paginated array of planning records enriched with batch information
   */
  async getQCRecords(page = 1, limit = 10, search = "") {
    try {
      // Ensure valid pagination parameters
      const pageNumber = Math.max(1, parseInt(String(page), 10));
      const pageSize = Math.max(1, parseInt(String(limit), 10));
      const skip = (pageNumber - 1) * pageSize;

      // Build search filter
      const searchFilter: any = {
        planningStatus: "QC",
        isDeleted: false,
      };

      if (search) {
        // Add search criteria to filter
        searchFilter["$or"] = [
          { uid: { $regex: search, $options: "i" } },
          { orderId: { $regex: search, $options: "i" } },
          { "product.name": { $regex: search, $options: "i" } },
        ];
      }

      // Count total matching records for pagination
      const total = await Planning.countDocuments(searchFilter);

      // Fetch records with pagination
      const planningRecords = await Planning.find(searchFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean();

      // Extract unique batch IDs for efficient lookup
      const batchIds = [
        ...new Set(planningRecords.map((record) => record.batchId)),
      ].filter((id) => id); // Filter out any undefined batch IDs

      // Fetch all relevant batches in one query
      const batches = await Batch.find({
        _id: { $in: batchIds },
        isDeleted: false,
      })
        .select("_id batchNumber")
        .lean();

      // Create a map for quick batch number lookup
      const batchMap = new Map();
      batches.forEach((batch) => {
        batchMap.set(batch._id.toString(), batch.batchNumber);
      });

      // Format the response data
      const formattedRecords = planningRecords.map((record) => ({
        createdAt: record.createdAt,
        id: record._id,
        batchId: record.batchId,
        uid: record.uid,
        orderId: record.orderId,
        productName: record.product?.name || "Unknown Product",
        batchNumber:
          batchMap.get(record.batchId?.toString()) || "Unknown Batch",
      }));

      logger.info(
        `Retrieved ${formattedRecords.length} QC records (page ${page}, limit ${limit})`
      );

      // Optional: Add audit for QC records view
      await this.auditService.logAudit({
        entityType: "qc",
        entityId: "system",
        action: "records_viewed",
        changedBy: "system",
        message: `QC records view (page ${page}, limit ${limit}${
          search ? ", search: " + search : ""
        })`,
      });

      return {
        success: true,
        data: {
          records: formattedRecords,
          pagination: {
            total,
            page: pageNumber,
            limit: pageSize,
            pages: Math.ceil(total / pageSize),
            hasNextPage: pageNumber * pageSize < total,
            hasPrevPage: pageNumber > 1,
          },
        },
      };
    } catch (error) {
      logger.error("Error fetching QC records:", error);
      throw error;
    }
  }

  /**
   * Get detailed product preview for a QC record
   * @param planId Planning record ID
   * @returns Detailed product information for QC
   */
  async getQCDetails(planId: string) {
    try {
      // Validate planId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(planId)) {
        throw new Error("Invalid planning ID format");
      }

      // Step 1: Fetch the Planning document using planId
      const planningRecord = await Planning.findById(planId).lean();

      if (!planningRecord) {
        throw new Error(
          `Planning record with ID ${planId} not found or deleted`
        );
      }

      // Step 2: Extract the product ID from the planning record
      const productId = planningRecord.product?.id;
      if (!productId) {
        throw new Error("Planning record does not contain a product ID");
      }

      // Step 3: Fetch the ProductItem using the product ID
      const productItem = await ProductItem.findById(productId).lean();

      if (!productItem) {
        throw new Error(`Product item for product ID ${productId} not found`);
      }

      // Step 4: Get the item_id field
      const itemId = productItem.item_id;
      if (!itemId) {
        throw new Error("Product item does not have an item_id");
      }

      // Step 4.1: Fetch batch information
      let batchInfo: {
        batchNumber: string;
        batchId: string;
      } = {
        batchNumber: "Unknown Batch",
        batchId: "",
      };

      if (planningRecord.batchId) {
        const batch = await Batch.findById(planningRecord.batchId).lean();
        if (batch) {
          batchInfo = {
            batchNumber: batch.batchNumber || `Batch ${batch._id}`,
            batchId: batch._id.toString(),
          };
        }
      }

      const allProducts = await Product.find({ isDeleted: false }).lean();

      // Step 5: Fetch the Product document
      const product = allProducts.find((product) => {
        return Object.entries(product.variantConfigurations || {}).some(
          ([key, config]) => config.zohoItemId === itemId
        );
      });

      logger.info(`Found product with ID ${productId} for QC record ${planId}`);

      if (!product) {
        throw new Error(`Product with ID ${productId} not found`);
      }

      // Step 6: Find the matching variant configuration
      let matchedVariantKey: string | null = null;
      let matchedVariantConfig: any = null;

      // Loop through variantConfigurations to find the one with matching Zoho item ID
      Object.entries(product.variantConfigurations || {}).forEach(
        ([key, config]: [string, any]) => {
          if (config.inventory && config.zohoItemId === itemId) {
            matchedVariantKey = key;
            matchedVariantConfig = config;
          }
        }
      );

      if (!matchedVariantKey || !matchedVariantConfig) {
        throw new Error(
          `No variant configuration found with Zoho item ID ${itemId}`
        );
      }

      // Step 7: Extract print configurations, mockup images, and thumbnails
      let printConfigurations = matchedVariantConfig.printConfigurations || [];

      // Process print configurations to generate signed URLs for artwork
      printConfigurations = await Promise.all(
        printConfigurations.map(async (config: any) => {
          if (config.artwork && config.artwork.url) {
            try {
              // Get the file path from the URL
              const urlObj = new URL(config.artwork.url);
              const filePath = urlObj.pathname.substring(1); // Remove leading slash

              // Generate a signed URL
              const signedUrl = await s3Service.generatePreSignedUrl(filePath);

              // Return the configuration with signed URL for artwork
              return {
                ...config,
                artwork: {
                  ...config.artwork,
                  url: signedUrl || config.artwork.url, // Fall back to original URL if signing fails
                },
              };
            } catch (err) {
              logger.warn(`Failed to generate signed URL for artwork: ${err}`);
              return config;
            }
          }
          return config;
        })
      );

      // Transform mockImages array and generate signed URLs
      let mockupImages: string[] = [];
      if (product.mockImages && product.mockImages.length > 0) {
        mockupImages = await Promise.all(
          product.mockImages.map(async (img) => {
            if (img.url) {
              try {
                // Get the file path from the URL
                const urlObj = new URL(img.url);
                const filePath = urlObj.pathname.substring(1); // Remove leading slash

                // Generate a signed URL
                const signedUrl = await s3Service.generatePreSignedUrl(
                  filePath
                );

                // Return the signed URL or original URL as fallback
                return signedUrl || img.url;
              } catch (err) {
                logger.warn(
                  `Failed to generate signed URL for mockup image: ${err}`
                );
                return img.url;
              }
            }
            return "";
          })
        );
      }

      // Transform thumbnails array and generate signed URLs
      let thumbnails: any[] = [];
      if (product.thumbnails && product.thumbnails.length > 0) {
        thumbnails = await Promise.all(
          product.thumbnails.map(async (thumbnail) => {
            if (thumbnail.url) {
              try {
                // Get the file path from the URL
                const urlObj = new URL(thumbnail.url);
                const filePath = urlObj.pathname.substring(1); // Remove leading slash

                // Generate a signed URL
                const signedUrl = await s3Service.generatePreSignedUrl(
                  filePath
                );

                // Return the thumbnail object with signed URL
                return {
                  ...thumbnail,
                  url: signedUrl || thumbnail.url, // Fall back to original URL if signing fails
                };
              } catch (err) {
                logger.warn(
                  `Failed to generate signed URL for thumbnail: ${err}`
                );
                return thumbnail;
              }
            }
            return thumbnail;
          })
        );
      }

      logger.info(
        `Successfully retrieved QC details for planning record ${planId}`
      );

      // Step 8: Return the formatted response with signed URLs for mockup images and thumbnails
      return {
        success: true,
        data: {
          productId,
          variantKey: matchedVariantKey,
          zohoItemId: itemId,
          printConfigurations,
          mockupImages,
          thumbnails,
          productName: product.title || "Unknown Product",
          planningStatus: planningRecord.planningStatus,
          orderId: planningRecord.orderId,
          uid: planningRecord.uid || "",
          batchNumber: batchInfo.batchNumber,
          batchId: batchInfo.batchId,
        },
      };
    } catch (error: any) {
      logger.error(
        `Error fetching QC details for planning ID ${planId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Update planning record QC status (Pass/Fail) and move to Kiting
   * @param planId Planning record ID
   * @param status QC status (pass or fail)
   * @param reason Optional reason for failure
   * @param userId User who performed the QC check
   */
  async updateQCStatus(
    planId: string,
    status: "pass" | "fail",
    reason: string | null = null,
    userId: string
  ) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate planId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(planId)) {
        throw new Error("Invalid planning ID format");
      }

      // First, get the current planning record for audit
      const currentPlanningRecord = await Planning.findById(planId)
        .session(session)
        .lean();
      if (!currentPlanningRecord) {
        throw new Error(`Planning record with ID ${planId} not found`);
      }

      const binNumber = await getNextSequence("bin", "B");

      // Find and update the planning record
      const planningRecord = await Planning.findOneAndUpdate(
        {
          _id: planId,
          planningStatus: "QC",
          isDeleted: false,
        },
        {
          $set: {
            planningStatus: status === "fail" ? "QC" : "Kitting", // Move to next status in workflow
            qcStatus: status,
            qcReason: status === "fail" ? reason : null,
            qcMarkedBy: userId,
            qcMarkedAt: new Date(),
            updatedBy: userId,
            updatedAt: new Date(),
            binNumber: status === "pass" ? binNumber : null,
          },
        },
        { new: true, session }
      );

      if (!planningRecord) {
        throw new Error(
          `Planning record with ID ${planId} not found or not in QC status`
        );
      }

      // Create audit entry for QC status update
      await this.auditService.logAudit({
        entityType: "qc",
        entityId: planId,
        orderId: planningRecord.orderId,
        uid: planningRecord.uid,
        action: status === "pass" ? "passed" : "failed",
        changedBy: userId,
        oldValue: {
          status: currentPlanningRecord.planningStatus || "pending",
          planningStatus: currentPlanningRecord.planningStatus,
        },
        newValue: {
          status: status,
          reason: status === "fail" ? reason : null,
          planningStatus: planningRecord.planningStatus,
          binNumber: status === "pass" ? binNumber : null,
        },
        message: `QC ${status === "pass" ? "passed" : "failed"}${
          status === "fail" ? `: ${reason}` : ""
        }`,
        session,
      });

      // If status is pass, also add audit for planning status change
      if (status === "pass") {
        await this.auditService.logAudit({
          entityType: "planning",
          entityId: planId,
          orderId: planningRecord.orderId,
          uid: planningRecord.uid,
          action: "status_changed",
          changedBy: userId,
          oldValue: "QC",
          newValue: "Kitting",
          message: `Planning status updated from QC to Kitting after passing QC`,
          session,
        });

        // Add audit for bin assignment
        await this.auditService.logAudit({
          entityType: "kitting",
          entityId: planId,
          orderId: planningRecord.orderId,
          uid: planningRecord.uid,
          action: "bin_assigned",
          changedBy: userId,
          newValue: { binNumber },
          message: `Assigned bin ${binNumber} for product`,
          session,
        });
      }

      // Check if this is the last record for the batch in QC status
      if (planningRecord.batchId && status === "pass") {
        const remainingRecords = await Planning.countDocuments({
          batchId: planningRecord.batchId,
          planningStatus: "QC",
          isDeleted: false,
        }).session(session);

        // If no more QC records in this batch, attempt to update batch status to Kitting Started
        if (remainingRecords === 0) {
          logger.info(
            `No more QC records in batch ${planningRecord.batchId}, checking for kitting status update`
          );

          // We'll update the batch outside of this transaction to avoid potential issues
        }
      }

      await session.commitTransaction();

      logger.info(
        `Completed QC for planning record ${planId} with status: ${status}`
      );

      // Now that the transaction is committed, if this was the last QC record and status is pass,
      // check if we need to update the batch to Kitting Started
      if (planningRecord.batchId && status === "pass") {
        const remainingRecords = await Planning.countDocuments({
          batchId: planningRecord.batchId,
          planningStatus: "QC",
          isDeleted: false,
        });

        if (remainingRecords === 0) {
          // If no more QC records, attempt to update batch status
          try {
            await this.kittingService.markBatchAsKittingCompleted(
              planningRecord.batchId.toString(),
              userId
            );
            logger.info(
              `Batch ${planningRecord.batchId} marked as Kitting Started`
            );
          } catch (error) {
            logger.error(`Error updating batch status: ${error}`);
            // Even if this fails, we don't want to fail the QC operation since it was successful
          }
        }
      }

      // Check if all products for this order have passed QC
      if (planningRecord.orderId && status === "pass") {
        try {
          // Count remaining QC records for this order
          const remainingOrderQCRecords = await Planning.countDocuments({
            orderId: planningRecord.orderId,
            planningStatus: "QC",
            isDeleted: false,
          });

          // If no more QC records for this order, create Pragma order
          if (remainingOrderQCRecords === 0) {
            logger.info(
              `All QC completed for order ${planningRecord.orderId}, creating Pragma order`
            );

            // Get the order details
            const order = await Order.findOne({
              orderId: planningRecord.orderId,
            }).lean();

            if (!order) {
              logger.error(
                `Could not find order with ID ${planningRecord.orderId}`
              );
              return {
                success: true,
                message: `Planning record QC marked as ${status} and moved to Kitting`,
                data: planningRecord,
              };
            }

            // Get all planning records for this order
            const allPlanningRecords = await Planning.find({
              orderId: planningRecord.orderId,
              isDeleted: false,
            }).lean();

            // Format order data for Pragma
            const pragmaOrderData = formatOrderForPragma(
              order,
              allPlanningRecords
            );

            // Send to Pragma
            try {
              const pragmaResult = await pragmaService.createOrder(
                pragmaOrderData
              );
              logger.info(`Prgma Response: ${JSON.stringify(pragmaResult)}`);

              // Update order with Pragma reference
              await Order.findOneAndUpdate(
                { orderId: planningRecord.orderId },
                {
                  $set: {
                    pragmaOrderId: pragmaResult.data?.id || null,
                    pragmaSyncStatus: "synced",
                    pragmaSyncedAt: new Date(),
                    updatedAt: new Date(),
                    updatedBy: userId,
                  },
                }
              );

              logger.info(
                `Successfully created Pragma order for order ${planningRecord.orderId}`
              );
            } catch (pragmaError) {
              logger.error(
                `Error creating Pragma order for order ${planningRecord.orderId}:`,
                pragmaError
              );

              // Update order with failed sync status
              await Order.findOneAndUpdate(
                { orderId: planningRecord.orderId },
                {
                  $set: {
                    pragmaSyncStatus: "failed",
                    pragmaSyncError:
                      pragmaError &&
                      typeof pragmaError === "object" &&
                      "message" in pragmaError
                        ? (pragmaError as any).message
                        : "Unknown error",
                    updatedAt: new Date(),
                    updatedBy: userId,
                  },
                }
              );
            }
          }
        } catch (error) {
          logger.error(`Error checking order QC completion: ${error}`);
          // We don't want to fail the QC operation if Pragma sync fails
        }
      }

      return {
        success: true,
        message: `Planning record QC marked as ${status} and moved to Kiting`,
        data: planningRecord,
      };
    } catch (error) {
      await session.abortTransaction();
      logger.error(
        `Error updating QC status for planning ID ${planId}:`,
        error
      );
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Get audit history for a QC record
   * @param planningId Planning ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getQCAuditHistory(planningId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "qc",
        planningId,
        page,
        limit
      );
    } catch (error) {
      logger.error(`Error fetching audit history for QC ${planningId}:`, error);
      throw error;
    }
  }
}
