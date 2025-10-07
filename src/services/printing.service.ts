import mongoose from "mongoose";
import Planning from "../models/planning.model";
import Batch from "../models/batch.model";
import { logger } from "../winston";
import { AuditHistoryService } from "./audit-history.service";

export class PrintingService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  /**
   * Get all planning records with Printing status with pagination
   * @param page Current page number (defaults to 1)
   * @param limit Number of records per page (defaults to 10)
   * @param search Optional search query for filtering records
   * @returns Paginated array of planning records enriched with batch information
   */
  async getPrintingRecords(page = 1, limit = 10, search = "") {
    try {
      // Ensure valid pagination parameters
      const pageNumber = Math.max(1, parseInt(String(page), 10));
      const pageSize = Math.max(1, parseInt(String(limit), 10));
      const skip = (pageNumber - 1) * pageSize;

      // Build search filter
      const searchFilter: any = {
        planningStatus: "Printing",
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
        `Retrieved ${formattedRecords.length} printing records (page ${page}, limit ${limit})`
      );

      // Optional: Add audit for printing records view
      await this.auditService.logAudit({
        entityType: "printing",
        entityId: "system",
        action: "records_viewed",
        changedBy: "system",
        message: `Printing records view (page ${page}, limit ${limit}${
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
      logger.error("Error fetching printing records:", error);
      throw error;
    }
  }

  /**
   * Mark a planning record as completed (move to QC status)
   * @param planId Planning record ID
   * @param userId User ID who completed the printing
   */
  async completePrinting(planId: string, userId: string) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Validate planId is a valid ObjectId
      if (!mongoose.Types.ObjectId.isValid(planId)) {
        throw new Error("Invalid planning ID format");
      }

      // Find the planning record first (for audit purposes)
      const currentPlanningRecord = await Planning.findById(planId)
        .session(session)
        .lean();
      if (!currentPlanningRecord) {
        throw new Error(`Planning record with ID ${planId} not found`);
      }

      // Find and update the planning record
      const planningRecord = await Planning.findOneAndUpdate(
        {
          _id: planId,
          planningStatus: "Printing", // Ensure we're updating a record in Printing status
          isDeleted: false,
        },
        {
          $set: {
            planningStatus: "QC", // Move to next status in workflow
            updatedBy: userId,
            updatedAt: new Date(),
          },
        },
        { new: true, session }
      );

      if (!planningRecord) {
        throw new Error(
          `Planning record with ID ${planId} not found or not in Printing status`
        );
      }

      // Add audit for printing completion
      await this.auditService.logAudit({
        entityType: "printing",
        entityId: planId,
        uid: planningRecord.uid,
        orderId: planningRecord.orderId,
        action: "completed",
        changedBy: userId,
        message: `Printing completed for product ${
          planningRecord.product?.name || "Unknown"
        }`,
        session,
      });

      // Add audit for planning status change
      await this.auditService.logAudit({
        entityType: "planning",
        entityId: planId,
        uid: planningRecord.uid,
        orderId: planningRecord.orderId,
        action: "status_changed",
        changedBy: userId,
        oldValue: "Printing",
        newValue: "QC",
        message: `Planning status updated from Printing to QC`,
        session,
      });

      // Check if this is the last record for the batch
      const remainingRecords = await Planning.countDocuments({
        batchId: planningRecord.batchId,
        planningStatus: "Printing",
        isDeleted: false,
      }).session(session);

      // If no more printing records in this batch, update batch status
      if (remainingRecords === 0 && planningRecord.batchId) {
        const batch = await Batch.findById(planningRecord.batchId)
          .session(session)
          .lean();
        const oldStatus = batch?.batchStatus || "Unknown";

        await Batch.findByIdAndUpdate(
          planningRecord.batchId,
          {
            $set: {
              batchStatus: "Printing Completed",
              updatedBy: userId,
              updatedAt: new Date(),
            },
          },
          { session }
        );

        // Add audit for batch status change
        await this.auditService.logAudit({
          entityType: "batch",
          entityId: planningRecord.batchId.toString(),
          action: "status_changed",
          changedBy: userId,
          oldValue: oldStatus,
          newValue: "Printing Completed",
          message: `Batch status updated to Printing Completed`,
          session,
        });

        logger.info(
          `Updated batch ${planningRecord.batchId} status to Printing Completed`
        );
      }

      await session.commitTransaction();

      logger.info(`Completed printing for planning record ${planId}`);

      return {
        success: true,
        message: "Planning record marked as completed and moved to QC",
        data: planningRecord,
      };
    } catch (error) {
      await session.abortTransaction();
      logger.error(
        `Error completing printing for planning ID ${planId}:`,
        error
      );
      throw error;
    } finally {
      session.endSession();
    }
  }

  /**
   * Get audit history for a printing record
   * @param planningId Planning ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getPrintingAuditHistory(planningId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "printing",
        planningId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching audit history for printing ${planningId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all audit history for a batch related to printing
   * @param batchId Batch ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getBatchPrintingAuditHistory(batchId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryForEntity(
        "printing",
        batchId,
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching printing audit history for batch ${batchId}:`,
        error
      );
      throw error;
    }
  }
}
