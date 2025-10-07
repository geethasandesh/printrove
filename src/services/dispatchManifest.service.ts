import { logger } from "../winston";
import DispatchManifest, {
  IDispatchManifest,
} from "../models/dispatchManifest.model";
import { getNextSequence } from "../utils/sequence.helper";
import {
  CreateDispatchManifestDto,
  PaginatedDispatchManifestResponse,
  UpdateDispatchOrdersDto,
} from "../dto/dispatchManifest.dto";
import Order from "../models/orders.model";
import mongoose from "mongoose";
import { AuditHistoryService } from "./audit-history.service";

export class DispatchManifestService {
  private auditService: AuditHistoryService;

  constructor() {
    this.auditService = new AuditHistoryService();
  }

  /**
   * Create a new dispatch manifest
   * @param data Dispatch manifest data from request
   * @param userId ID of the user creating the manifest
   * @returns Created dispatch manifest
   */
  async createDispatchManifest(
    data: CreateDispatchManifestDto,
    userId: string
  ): Promise<IDispatchManifest> {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      logger.info("Creating new dispatch manifest");

      // Validate required fields
      if (
        !data.pickupPerson ||
        !data.pickupPersonNumber ||
        !data.shippingCompany
      ) {
        throw new Error(
          "Required fields missing: pickupPerson, pickupPersonNumber, and shippingCompany are required"
        );
      }

      // Generate a unique manifest ID
      const manifestId = await getNextSequence("dispatchManifest", "DSP");

      // Create new dispatch manifest
      const dispatchManifest = new DispatchManifest({
        manifestId,
        pickupPerson: data.pickupPerson.trim(),
        pickupPersonNumber: data.pickupPersonNumber.trim(),
        shippingCompany: data.shippingCompany.trim(),
        orderIds: [], // Initially empty
        status: "PENDING",
        createdBy: userId,
        updatedBy: userId,
      });

      // Save to database
      const savedManifest = await dispatchManifest.save({ session });

      // Create audit entry for manifest creation
      await this.auditService.logAudit({
        entityType: "dispatch",
        entityId: savedManifest.id.toString(),
        action: "created",
        changedBy: userId,
        newValue: savedManifest.toObject(),
        message: `Dispatch manifest ${manifestId} created for ${data.shippingCompany} with pickup person ${data.pickupPerson}`,
        session,
      });

      logger.info(`Created dispatch manifest with ID: ${manifestId}`);

      await session.commitTransaction();
      return savedManifest;
    } catch (error: any) {
      await session.abortTransaction();
      logger.error("Error creating dispatch manifest:", error);
      throw new Error(`Failed to create dispatch manifest: ${error.message}`);
    } finally {
      session.endSession();
    }
  }

  /**
   * Get paginated list of dispatch manifests
   * @param page Page number (1-based)
   * @param limit Number of items per page
   * @param search Optional search term for filtering
   * @returns Paginated list of dispatch manifests
   */
  async getDispatchManifests(
    page = 1,
    limit = 10,
    search = ""
  ): Promise<PaginatedDispatchManifestResponse> {
    try {
      // Ensure valid pagination parameters
      const pageNumber = Math.max(1, parseInt(page.toString()));
      const pageSize = Math.max(1, parseInt(limit.toString()));
      const skip = (pageNumber - 1) * pageSize;

      // Build search filter
      const searchFilter: any = {
        isDeleted: false,
      };

      if (search) {
        // Add search criteria
        searchFilter["$or"] = [
          { manifestId: { $regex: search, $options: "i" } },
          { pickupPerson: { $regex: search, $options: "i" } },
          { shippingCompany: { $regex: search, $options: "i" } },
        ];
      }

      // Count total matching records
      const total = await DispatchManifest.countDocuments(searchFilter);

      // Fetch manifests with pagination and sorting
      const manifests = await DispatchManifest.find(searchFilter)
        .sort({ createdAt: -1 }) // Sort by creation time descending
        .skip(skip)
        .limit(pageSize);

      // Transform to response DTOs
      const manifestDtos = manifests.map((m) => ({
        manifestId: m.manifestId,
        createdTime: m.createdAt,
        pickupPerson: m.pickupPerson,
        pickupPersonNumber: m.pickupPersonNumber,
        shippingCompany: m.shippingCompany,
        orderIds: m.orderIds,
        status: m.status,
      }));

      logger.info(
        `Retrieved ${manifestDtos.length} dispatch manifests (page ${pageNumber}, limit ${pageSize})`
      );

      // Optional: Add audit for dispatch manifests view
      await this.auditService.logAudit({
        entityType: "dispatch",
        entityId: "system",
        action: "manifests_viewed",
        changedBy: "system",
        message: `Dispatch manifests viewed (page ${pageNumber}, limit ${pageSize}${
          search ? ", search: " + search : ""
        })`,
      });

      return {
        success: true,
        data: manifestDtos,
        totalItems: total,
        totalPages: Math.ceil(total / pageSize),
        currentPage: pageNumber,
      };
    } catch (error: any) {
      logger.error("Error retrieving dispatch manifests:", error);
      throw new Error(
        `Failed to retrieve dispatch manifests: ${error.message}`
      );
    }
  }

  /**
   * Update orders associated with a dispatch manifest
   * @param data Update data containing manifestId and orderIds
   * @param userId ID of the user performing the update
   * @returns Updated dispatch manifest
   */
  async updateDispatchOrders(
    data: UpdateDispatchOrdersDto,
    userId: string
  ): Promise<IDispatchManifest> {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const { manifestId, orderIds } = data;

      if (!manifestId) {
        throw new Error("Manifest ID is required");
      }

      if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
        throw new Error("At least one order ID is required");
      }

      // Find the manifest
      const manifest = await DispatchManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Dispatch manifest with ID ${manifestId} not found`);
      }

      // Validate that all order IDs exist
      const orderCount = await Order.countDocuments({
        orderId: { $in: orderIds },
        isDeleted: false,
      }).session(session);

      if (orderCount !== orderIds.length) {
        throw new Error("One or more order IDs do not exist in the system");
      }

      // Store old order IDs for audit
      const oldOrderIds = [...manifest.orderIds];

      // Update the manifest with new order IDs
      manifest.orderIds = [...new Set(orderIds)]; // Remove duplicates
      manifest.updatedBy = userId;
      manifest.updatedAt = new Date();

      // Save changes
      const updatedManifest = await manifest.save({ session });

      // Create audit entry for orders update
      await this.auditService.logAudit({
        entityType: "dispatch",
        entityId: manifest.id.toString(),
        action: "orders_updated",
        changedBy: userId,
        oldValue: { orderIds: oldOrderIds },
        newValue: { orderIds: updatedManifest.orderIds },
        message: `Updated dispatch manifest ${manifestId} with ${orderIds.length} orders`,
        session,
      });

      // Create individual audit entries for each order
      const orderAuditPromises = orderIds.map((orderId) => {
        if (!oldOrderIds.includes(orderId)) {
          return this.auditService.logAudit({
            entityType: "dispatch",
            entityId: manifest.id.toString(),
            orderId: orderId,
            action: "order_added",
            changedBy: userId,
            message: `Order ${orderId} added to dispatch manifest ${manifestId}`,
            session,
          });
        }
        return Promise.resolve();
      });

      await Promise.all(orderAuditPromises);

      logger.info(
        `Updated dispatch manifest ${manifestId} with ${orderIds.length} orders`
      );

      await session.commitTransaction();
      return updatedManifest;
    } catch (error: any) {
      await session.abortTransaction();
      logger.error("Error updating dispatch manifest orders:", error);
      throw new Error(
        `Failed to update dispatch manifest orders: ${error.message}`
      );
    } finally {
      session.endSession();
    }
  }

  /**
   * Get a dispatch manifest by ID
   * @param manifestId Dispatch manifest ID
   * @returns Dispatch manifest or null if not found
   */
  async getDispatchManifestById(
    manifestId: string
  ): Promise<IDispatchManifest | null> {
    try {
      const manifest = await DispatchManifest.findOne({
        manifestId,
        isDeleted: false,
      });

      // Add audit for manifest view
      if (manifest) {
        await this.auditService.logAudit({
          entityType: "dispatch",
          entityId: manifest.id.toString(),
          action: "viewed",
          changedBy: "system",
          message: `Dispatch manifest ${manifestId} viewed`,
        });
      }

      return manifest;
    } catch (error: any) {
      logger.error("Error retrieving dispatch manifest:", error);
      throw new Error(`Failed to retrieve dispatch manifest: ${error.message}`);
    }
  }

  /**
   * Update the status of a dispatch manifest
   * @param manifestId ID of the manifest to update
   * @param status New status value
   * @param userId ID of the user performing the update
   * @returns Updated manifest
   */
  async updateManifestStatus(
    manifestId: string,
    status: "PENDING" | "PROCESSING" | "COMPLETED" | "CANCELLED",
    userId: string
  ): Promise<IDispatchManifest> {
    // Start a session for transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      if (!manifestId) {
        throw new Error("Manifest ID is required");
      }

      // Validate status
      const validStatuses = ["PENDING", "PROCESSING", "COMPLETED", "CANCELLED"];
      if (!validStatuses.includes(status)) {
        throw new Error(
          `Invalid status: ${status}. Must be one of ${validStatuses.join(
            ", "
          )}`
        );
      }

      // Find the manifest
      const manifest = await DispatchManifest.findOne({
        manifestId,
        isDeleted: false,
      }).session(session);

      if (!manifest) {
        throw new Error(`Dispatch manifest with ID ${manifestId} not found`);
      }

      // Store old status for audit
      const oldStatus = manifest.status;

      // Update status
      manifest.status = status;
      manifest.updatedBy = userId;

      // Create audit entry for status change
      await this.auditService.logAudit({
        entityType: "dispatch",
        entityId: manifest.id.toString(),
        action: "status_changed",
        changedBy: userId,
        oldValue: { status: oldStatus },
        newValue: { status },
        message: `Dispatch manifest ${manifestId} status updated from ${oldStatus} to ${status}`,
        session,
      });

      // If marking as completed, perform additional actions
      if (status === "COMPLETED") {
        // Additional logic for order status updates, validation, etc.
        // For example, update the status of all orders in the manifest
        if (manifest.orderIds.length === 0) {
          throw new Error(
            "Cannot mark manifest as complete: No orders associated"
          );
        }

        // Get all orders for audit
        const orders = await Order.find({
          orderId: { $in: manifest.orderIds },
          isDeleted: false,
        })
          .session(session)
          .lean();

        // Update orders status to dispatched
        await Order.updateMany(
          {
            orderId: { $in: manifest.orderIds },
            isDeleted: false,
          },
          {
            $set: {
              orderStatus: "Dispatched",
              dispatchDate: new Date(),
              dispatchManifest: manifestId,
            },
          }
        ).session(session);

        logger.info(
          `Updated ${manifest.orderIds.length} orders to Dispatched status`
        );

        // Create audit entries for each order
        const orderAuditPromises = orders.map((order) =>
          this.auditService.logAudit({
            entityType: "order",
            entityId: order._id.toString(),
            orderId: order.orderId,
            action: "status_changed",
            changedBy: userId,
            oldValue: { orderStatus: order.orderStatus },
            newValue: {
              orderStatus: "Dispatched",
              dispatchDate: new Date(),
              dispatchManifest: manifestId,
            },
            message: `Order ${order.orderId} status updated to Dispatched via manifest ${manifestId}`,
            session,
          })
        );

        await Promise.all(orderAuditPromises);

        // Create summary audit entry for dispatch completion
        await this.auditService.logAudit({
          entityType: "dispatch",
          entityId: manifest.id.toString(),
          action: "completed",
          changedBy: userId,
          message: `Dispatch manifest ${manifestId} completed with ${manifest.orderIds.length} orders dispatched with ${manifest.shippingCompany}`,
          session,
        });
      }

      // Save changes
      const updatedManifest = await manifest.save({ session });

      logger.info(`Updated manifest ${manifestId} status to ${status}`);

      await session.commitTransaction();
      return updatedManifest;
    } catch (error: any) {
      await session.abortTransaction();
      logger.error("Error updating dispatch manifest status:", error);
      throw new Error(
        `Failed to update dispatch manifest status: ${error.message}`
      );
    } finally {
      session.endSession();
    }
  }

  /**
   * Get audit history for a dispatch manifest
   * @param manifestId Manifest ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getDispatchManifestAuditHistory(
    manifestId: string,
    page = 1,
    limit = 20
  ) {
    try {
      // First, get the MongoDB ID from the manifest ID
      const manifest = await DispatchManifest.findOne({
        manifestId,
        isDeleted: false,
      }).select("_id");

      if (!manifest) {
        throw new Error(`Dispatch manifest with ID ${manifestId} not found`);
      }

      return this.auditService.getAuditHistoryForEntity(
        "dispatch",
        manifest.id.toString(),
        page,
        limit
      );
    } catch (error) {
      logger.error(
        `Error fetching audit history for manifest ${manifestId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get all dispatch audit history for an order
   * @param orderId Order ID
   * @param page Page number
   * @param limit Items per page
   * @returns Paginated audit history
   */
  async getOrderDispatchAuditHistory(orderId: string, page = 1, limit = 20) {
    try {
      return this.auditService.getAuditHistoryByOrderId(orderId, page, limit);
    } catch (error) {
      logger.error(
        `Error fetching dispatch audit history for order ${orderId}:`,
        error
      );
      throw error;
    }
  }
}
