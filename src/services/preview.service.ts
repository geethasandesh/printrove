import mongoose from "mongoose";
import Planning from "../models/planning.model";
import Batch from "../models/batch.model";
import Product from "../models/product.model";
import ProductItem from "../models/productItem.model";
import PreviewStatus from "../models/previewStatus.model";

import { logger } from "../winston";
import { s3Service } from "./s3.service"; // Import the existing S3 service
import { AuditHistoryService } from "./audit-history.service";

export class PreviewService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  /**
   * Fetch all planning records with status "Printing"
   * @returns Array of planning records enriched with batchNumber
   */
  async getPrintingRecords() {
    try {
      // Find all planning records with "Printing" status
      const planningRecords = await Planning.find({
        planningStatus: "Preview",
        isDeleted: false,
      })
        .sort({ createdAt: -1 })
        .lean();

      // Extract unique batch IDs for efficient lookup
      const batchIds = [
        ...new Set(planningRecords.map((record) => record.batchId)),
      ];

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

      logger.info(`Retrieved ${formattedRecords.length} printing records`);

      return {
        success: true,
        data: {
          records: formattedRecords,
          count: formattedRecords.length,
        },
      };
    } catch (error) {
      logger.error("Error fetching printing records:", error);
      throw error;
    }
  }

  /**
   * Get detailed preview information for a specific planning record
   * @param planningId The ID of the planning record to preview
   * @returns Detailed product information including print configurations and mockup images
   */
  async getPreviewDetails(planningId: string) {
    try {
      // Validate planningId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(planningId)) {
        throw new Error("Invalid planning ID format");
      }

      // Step 1: Fetch the Planning document using planningId
      const planningRecord = await Planning.findById(planningId).lean();

      if (!planningRecord) {
        throw new Error(
          `Planning record with ID ${planningId} not found or deleted`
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
      let batchInfo: { batchNumber: string; batchId: any } = {
        batchNumber: "Unknown Batch",
        batchId: null,
      };

      if (planningRecord.batchId) {
        const batch = await Batch.findById(planningRecord.batchId).lean();
        if (batch) {
          batchInfo = {
            batchNumber: batch.batchNumber || `Batch ${batch._id}`,
            batchId: batch._id,
          };
        }
      }

      // Step 4.2: Fetch bin information
      let binInfo: { binName: string; binId: any | null } = {
        binName: "Unknown Bin",
        binId: null,
      };

      const allProducts = await Product.find({ isDeleted: false }).lean();
      // Step 5: Fetch the Product document
      const product = allProducts.find((product) => {
        return Object.entries(product.variantConfigurations || {}).some(
          ([key, config]) => config.zohoItemId === itemId
        );
      });

      logger.info(
        `Found product with ID ${productId} for planning record ${planningId}`
      );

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
        `Successfully retrieved preview details for planning record ${planningId}`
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
          thumbnails, // Added thumbnails to the response
          productName: product.title || "Unknown Product",
          planningStatus: planningRecord.planningStatus,
          orderId: planningRecord.orderId,
          uid: planningRecord.uid || "",
          // Add batch information
          batchNumber: batchInfo.batchNumber,
          batchId: batchInfo.batchId,
          // Add bin information
          binName: binInfo.binName,
          binId: binInfo.binId,
        },
      };
    } catch (error: any) {
      logger.error(
        `Error fetching preview details for planning ID ${planningId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Update preview status and progress planning to next status
   * @param planningId The ID of the planning record
   * @param status The status of the preview (pass/fail)
   * @param reason Reason for failure (required if status is 'fail')
   * @param userId User who updated the preview
   * @returns Updated planning record
   */
  async updatePreviewStatus(
    planningId: string,
    status: "pass" | "fail",
    reason: string | null = null,
    userId: string
  ) {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate planningId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(planningId)) {
        throw new Error("Invalid planning ID format");
      }

      // Validate status
      if (!["pass", "fail"].includes(status)) {
        throw new Error("Invalid status. Must be 'pass' or 'fail'");
      }

      // If status is 'fail', reason is required
      if (status === "fail" && !reason) {
        throw new Error("Reason is required when status is 'fail'");
      }

      // Step 1: Fetch the Planning document using planningId
      const planningRecord = await Planning.findById(planningId)
        .session(session)
        .lean();

      if (!planningRecord) {
        throw new Error(
          `Planning record with ID ${planningId} not found or deleted`
        );
      }

      // Validate that the planning is in Preview status
      if (planningRecord.planningStatus !== "Preview") {
        throw new Error(
          `Planning record with ID ${planningId} is not in Preview status. Current status: ${planningRecord.planningStatus}`
        );
      }

      // Step 2: Get the batch ID from the planning record
      const batchId = planningRecord.batchId;
      if (!batchId) {
        throw new Error("Planning record does not contain a batch ID");
      }

      // Step 3: Fetch the Batch document
      const batch = await Batch.findById(batchId).session(session);
      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      // Step 4: Create a preview status record
      const previewStatusRecord = new PreviewStatus({
        planningId,
        status,
        reason: status === "fail" ? reason : null,
        createdBy: userId,
        createdAt: new Date(),
      });

      await previewStatusRecord.save({ session });

      // Create audit entry for preview status update
      await this.auditService.logAudit({
        entityType: "preview",
        entityId: planningId,
        orderId: planningRecord.orderId,
        uid: planningRecord.uid,
        action: "status_updated",
        changedBy: userId,
        newValue: {
          status,
          reason: status === "fail" ? reason : null,
        },
        message: `Preview status updated to ${status}${
          status === "fail" ? `: ${reason}` : ""
        }`,
        session,
      });

      // Step 5: Update planning status based on preview result
      if (status === "pass") {
        // If pass, move planning to "Printing" status
        await Planning.findByIdAndUpdate(
          planningId,
          {
            $set: {
              planningStatus: "Printing", // This should be a valid status
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { session }
        );

        logger.info(`Updated planning record ${planningId} to Printing status`);

        // Add audit for planning status change
        await this.auditService.logAudit({
          entityType: "planning",
          entityId: planningId,
          orderId: planningRecord.orderId,
          uid: planningRecord.uid,
          action: "status_changed",
          changedBy: userId,
          oldValue: "Preview",
          newValue: "Printing",
          message: `Planning status updated from Preview to Printing due to successful preview`,
          session,
        });
      } else {
        // If fail, move planning back to "Received" status or another valid status
        // Store the failure reason as metadata rather than an invalid status
        await Planning.findByIdAndUpdate(
          planningId,
          {
            $set: {
              planningStatus: "Received", // Use a valid status from your enum
              updatedBy: userId,
              updatedAt: new Date(),
              // Store failure information in separate fields instead
              previewResult: "failed",
              previewFailReason: reason,
            },
          },
          { session }
        );

        logger.info(
          `Updated planning record ${planningId} to Received status due to preview failure`
        );

        // Add audit for planning status change
        await this.auditService.logAudit({
          entityType: "planning",
          entityId: planningId,
          orderId: planningRecord.orderId,
          uid: planningRecord.uid,
          action: "status_changed",
          changedBy: userId,
          oldValue: "Preview",
          newValue: "Received",
          message: `Planning status reverted from Preview to Received due to failed preview: ${reason}`,
          session,
        });
      }

      // Step 6: Check if all plannings in the batch are processed
      // Get all planning records for this batch that were in Preview status
      const batchPlanningRecords = await Planning.find({
        batchId: batchId,
        isDeleted: false,
      }).session(session);

      // Check if all plannings have been processed (no longer in Preview status)
      const allProcessed = batchPlanningRecords.every(
        (record) => record.planningStatus !== "Preview"
      );

      // If all plannings are processed, update batch status
      if (allProcessed) {
        const batchId = planningRecord.batchId.toString();
        await Batch.findByIdAndUpdate(
          batchId,
          {
            $set: {
              batchStatus: "Preview Completed",
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { session }
        );

        logger.info(`Updated batch ${batchId} status to Preview Completed`);

        // Add audit for batch status change
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: batchId,
          action: "status_changed",
          changedBy: userId,
          oldValue: "Preview", // Assuming old status was "Preview"
          newValue: "Preview Completed",
          message: `Batch status updated to Preview Completed`,
          session,
        });
      }

      // Commit the transaction
      await session.commitTransaction();

      // Return the updated planning record
      const updatedPlanning = await Planning.findById(planningId).lean();

      return {
        success: true,
        message: `Preview status updated to ${status}`,
        data: updatedPlanning,
      };
    } catch (error: any) {
      // Abort the transaction on error
      await session.abortTransaction();

      logger.error(
        `Error updating preview status for planning ID ${planningId}:`,
        error
      );

      throw error;
    } finally {
      // End the session
      session.endSession();
    }
  }

  /**
   * Get audit history for a preview
   * @param planningId Planning ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getPreviewAuditHistory(planningId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "preview",
        planningId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching audit history for preview ${planningId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get audit history for a specific UID across all processes
   * @param uid The UID to query
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history for the UID
   */
  async getUidAuditHistory(uid: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryByUID(uid, page, limit);
    } catch (error) {
      logger.error(`Error fetching audit history for UID ${uid}:`, error);
      throw error;
    }
  }
}
