import mongoose from "mongoose";
import AuditHistory, { IAuditHistory } from "../models/audit-history.model";
import { logger } from "../winston";

export interface AuditLogOptions {
  entityType: string;
  entityId: string;
  action: string;
  changedBy: string;
  uid?: string;
  orderId?: string;
  oldValue?: any;
  newValue?: any;
  message?: string;
  session?: mongoose.ClientSession;
}

export class AuditHistoryService {
  /**
   * Log an audit entry
   */
  async logAudit(options: AuditLogOptions): Promise<IAuditHistory> {
    try {
      const { session, ...auditData } = options;
      const auditEntry = new AuditHistory(auditData);

      if (session) {
        return await auditEntry.save({ session });
      } else {
        return await auditEntry.save();
      }
    } catch (error) {
      logger.error("Error creating audit log:", error);
      throw error;
    }
  }

  /**
   * Get audit history for a specific entity
   */
  async getAuditHistoryForEntity(
    entityType: string,
    entityId: string,
    page = 1,
    limit = 20
  ) {
    try {
      const skip = (page - 1) * limit;
      const [records, total] = await Promise.all([
        AuditHistory.find({ entityType, entityId })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        AuditHistory.countDocuments({ entityType, entityId }),
      ]);

      return {
        data: records,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error(
        `Error fetching audit history for ${entityType} ${entityId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get audit history by UID (across entity types)
   */
  async getAuditHistoryByUID(uid: string, page = 1, limit = 20) {
    try {
      const skip = (page - 1) * limit;
      const [records, total] = await Promise.all([
        AuditHistory.find({ uid })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        AuditHistory.countDocuments({ uid }),
      ]);

      return {
        data: records,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error(`Error fetching audit history for UID ${uid}:`, error);
      throw error;
    }
  }

  /**
   * Get audit history by Order ID (across entity types)
   */
  async getAuditHistoryByOrderId(orderId: string, page = 1, limit = 20) {
    try {
      const skip = (page - 1) * limit;
      const [records, total] = await Promise.all([
        AuditHistory.find({ orderId })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        AuditHistory.countDocuments({ orderId }),
      ]);

      return {
        data: records,
        total,
        page,
        limit,
      };
    } catch (error) {
      logger.error(`Error fetching audit history for order ${orderId}:`, error);
      throw error;
    }
  }
}
