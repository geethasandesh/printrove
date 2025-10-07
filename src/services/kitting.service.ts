import mongoose from "mongoose";
import Planning from "../models/planning.model";
import Batch from "../models/batch.model";
import { getNextSequence } from "../utils/sequence.helper";
import { logger } from "../winston";
import { AuditHistoryService } from "./audit-history.service";

export class KittingService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  /**
   * Get all batches with at least one planning record in QC status
   */
  async getKittingBatches() {
    try {
      // First, find all unique batch IDs that have planning records in QC or Kitting status
      const eligiblePlanningRecords = await Planning.find({
        planningStatus: { $in: ["Kitting", "QC"] },
        isDeleted: false,
      })
        .distinct("batchId")
        .lean();

      if (!eligiblePlanningRecords || eligiblePlanningRecords.length === 0) {
        logger.info(
          "No batches found with planning records in QC or Kitting status"
        );
        return {
          success: true,
          data: [],
        };
      }

      // Convert string IDs to ObjectIDs for batch lookup
      const batchIds = eligiblePlanningRecords
        .map((id) =>
          mongoose.Types.ObjectId.isValid(id)
            ? new mongoose.Types.ObjectId(id)
            : null
        )
        .filter((id) => id !== null);

      // Find batch details
      const batches = await Batch.find({
        _id: { $in: batchIds },
        isDeleted: false,
      })
        .select("_id batchNumber createdAt orderIds")
        .lean();

      // For each batch, get the status counts and bin numbers
      const batchesWithDetails = await Promise.all(
        batches.map(async (batch) => {
          const batchId = batch._id.toString();

          // Count planning records by status
          const qcCount = await Planning.countDocuments({
            batchId,
            planningStatus: "QC",
            isDeleted: false,
          });

          const kittingCount = await Planning.countDocuments({
            batchId,
            planningStatus: "Kitting",
            isDeleted: false,
          });

          const totalCount = qcCount + kittingCount;

          // Get the bin number (if any records have been kitted)
          const kittedRecord = await Planning.findOne({
            batchId,
            planningStatus: "Kitting",
            binNumber: { $exists: true, $ne: null },
            isDeleted: false,
          })
            .select("binNumber")
            .lean();

          return {
            batchId: batch._id,
            batchNumber: batch.batchNumber,
            createdAt: batch.createdAt,
            orderIds: batch.orderIds || [],
            totalItems: totalCount,
            itemsInBin: kittingCount,
            pendingItems: qcCount,
            binNumber: kittedRecord?.binNumber || null,
            status: qcCount > 0 ? "In Progress" : "Completed",
          };
        })
      );

      // Sort by most recent first
      const sortedBatches = batchesWithDetails.sort((a, b) => {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return dateB - dateA; // Descending order (newest first)
      });

      logger.info(`Retrieved ${sortedBatches.length} kitting batches`);

      // Optional: Add audit for kitting batches view
      await this.auditService.logAudit({
        entityType: "kitting",
        entityId: "system",
        action: "batches_viewed",
        changedBy: "system",
        message: `Kitting batches list viewed`,
      });

      return {
        success: true,
        data: sortedBatches,
      };
    } catch (error) {
      logger.error("Error fetching kitting batches:", error);
      throw error;
    }
  }

  /**
   * Get all planning records for a specific batch
   * @param batchId Batch ID
   * @returns Planning records for the batch
   */
  async getBatchPlanningRecords(batchId: string) {
    try {
      // Validate batchId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(batchId)) {
        throw new Error("Invalid batch ID format");
      }

      // Find planning records for this batch
      const planningRecords = await Planning.find({
        batchId,
        planningStatus: { $in: ["QC", "Kitting"] },
        isDeleted: false,
      })
        .select("uid product.name planningStatus binNumber")
        .lean();

      logger.info(
        `Retrieved ${planningRecords.length} planning records for batch ${batchId}`
      );

      // Optional: Add audit for batch planning records view
      await this.auditService.logAudit({
        entityType: "kitting",
        entityId: batchId,
        action: "batch_records_viewed",
        changedBy: "system",
        message: `Planning records viewed for kitting batch ${batchId}`,
      });

      return {
        success: true,
        data: {
          planningRecords,
          count: planningRecords.length,
        },
      };
    } catch (error) {
      logger.error(
        `Error fetching planning records for batch ${batchId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Check if all planning records in a batch are in "Kitting" status and update batch status
   * @param batchId Batch ID to check
   * @param userId User who triggered the action
   * @returns Updated batch information
   */
  async updateBatchToKittingStarted(batchId: string, userId: string) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate batchId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(batchId)) {
        throw new Error("Invalid batch ID format");
      }

      // Find the batch
      const batch = await Batch.findById(batchId).session(session);

      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      // Check if the batch is already in Kitting Started or later status
      if (
        batch.batchStatus === "Kitting Started" ||
        batch.batchStatus === "Kitting Completed"
      ) {
        logger.info(
          `Batch ${batchId} is already in ${batch.batchStatus} status`
        );
        await session.abortTransaction();
        return {
          success: true,
          message: `Batch is already in ${batch.batchStatus} status`,
          data: batch,
        };
      }

      // Count planning records in QC status for this batch
      const qcCount = await Planning.countDocuments({
        batchId,
        planningStatus: "QC",
        isDeleted: false,
      }).session(session);

      // If there are still records in QC, don't update batch status
      if (qcCount > 0) {
        logger.info(
          `Batch ${batchId} still has ${qcCount} records in QC status`
        );
        await session.abortTransaction();
        return {
          success: false,
          message: `Batch still has ${qcCount} records in QC status`,
          data: null,
        };
      }

      // Count planning records in Kitting status for this batch
      const kittingCount = await Planning.countDocuments({
        batchId,
        planningStatus: "Kitting",
        isDeleted: false,
      }).session(session);

      // Only update if there are records in Kitting status
      if (kittingCount > 0) {
        const oldStatus = batch.batchStatus;

        // Update batch status to "Kitting Started"
        const updatedBatch = await Batch.findByIdAndUpdate(
          batchId,
          {
            $set: {
              batchStatus: "Kitting Started",
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { new: true, session }
        );

        logger.info(`Updated batch ${batchId} status to Kitting Started`);

        // Add audit for batch status change
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: batchId,
          action: "status_changed",
          changedBy: userId,
          oldValue: oldStatus,
          newValue: "Kitting Started",
          message: `Batch status updated to Kitting Started`,
          session,
        });

        // Add audit for kitting process started
        await this.auditService.logAudit({
          entityType: "kitting",
          entityId: batchId,
          action: "kitting_started",
          changedBy: userId,
          message: `Kitting process started for batch ${
            updatedBatch?.batchNumber ?? "unknown"
          }`,
          session,
        });

        await session.commitTransaction();

        return {
          success: true,
          message: "Batch status updated to Kitting Started",
          data: updatedBatch,
        };
      } else {
        // No records in Kitting status
        logger.info(`Batch ${batchId} has no records in Kitting status`);
        await session.abortTransaction();

        return {
          success: false,
          message: "Batch has no records in Kitting status",
          data: null,
        };
      }
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error updating batch ${batchId} status:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Mark a batch as "Kitting Completed"
   * @param batchId Batch ID to mark as completed
   * @param userId User who marked the batch as completed
   * @returns Updated batch information
   */
  async markBatchAsKittingCompleted(batchId: string, userId: string) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate batchId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(batchId)) {
        throw new Error("Invalid batch ID format");
      }

      // Find the batch
      const batch = await Batch.findById(batchId).session(session);

      if (!batch) {
        throw new Error(`Batch with ID ${batchId} not found`);
      }

      // Check if the batch is already marked as completed
      if (batch.batchStatus === "Kitting Completed") {
        logger.info(`Batch ${batchId} is already marked as Kitting Completed`);
        await session.abortTransaction();
        return {
          success: true,
          message: "Batch is already marked as Kitting Completed",
          data: batch,
        };
      }

      const oldStatus = batch.batchStatus;

      // Get the planning records being updated for audit
      const planningRecords = await Planning.find({
        batchId,
        planningStatus: "Kitting",
        isDeleted: false,
      })
        .session(session)
        .lean();

      // Update all planning records in this batch to move to the next stage (Packing)
      await Planning.updateMany(
        {
          batchId,
          planningStatus: "Kitting",
          isDeleted: false,
        },
        {
          $set: {
            planningStatus: "Packing",
            updatedBy: userId,
            updatedAt: new Date(),
          },
        }
      ).session(session);

      // Add audit entries for each planning record status change
      const planningAuditPromises = planningRecords.map((record) =>
        this.auditService.logAudit({
          entityType: "planning",
          entityId: record._id.toString(),
          uid: record.uid,
          orderId: record.orderId,
          action: "status_changed",
          changedBy: userId,
          oldValue: "Kitting",
          newValue: "Packing",
          message: `Planning status updated from Kitting to Packing`,
          session,
        })
      );

      await Promise.all(planningAuditPromises);

      // Update batch status to "Kitting Completed"
      const updatedBatch = await Batch.findByIdAndUpdate(
        batchId,
        {
          $set: {
            batchStatus: "Kitting Completed",
            updatedBy: userId,
            updatedAt: new Date(),
          },
        },
        { new: true, session }
      );

      // Add audit for batch status change
      await this.auditService.logAudit({
        entityType: "batch",
        entityId: batchId,
        action: "status_changed",
        changedBy: userId,
        oldValue: oldStatus,
        newValue: "Kitting Completed",
        message: `Batch status updated to Kitting Completed`,
        session,
      });

      // Add audit for kitting process completed
      await this.auditService.logAudit({
        entityType: "kitting",
        entityId: batchId,
        action: "kitting_completed",
        changedBy: userId,
        message: `Kitting process completed for batch ${updatedBatch?.batchNumber} with ${planningRecords.length} items moved to Packing`,
        session,
      });

      logger.info(`Marked batch ${batchId} as Kitting Completed`);

      await session.commitTransaction();

      return {
        success: true,
        message:
          "Batch marked as Kitting Completed and planning records moved to Packing",
        data: updatedBatch,
      };
    } catch (error) {
      await session.abortTransaction();
      logger.error(`Error marking batch ${batchId} as completed:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Get audit history for a kitting batch
   * @param batchId Batch ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getKittingAuditHistory(batchId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "kitting",
        batchId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching audit history for kitting batch ${batchId}:`,
        error
      );
      throw error;
    }
  }
}
