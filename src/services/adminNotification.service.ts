import AdminNotification, {
  IAdminNotification,
} from "../models/adminNotification.model";
import { logger } from "../winston";

export class AdminNotificationService {
  /**
   * Create a notification
   */
  async createNotification(
    type: IAdminNotification["type"],
    title: string,
    message: string,
    severity: IAdminNotification["severity"] = "medium",
    relatedEntity?: { type: string; id: string },
    metadata?: any
  ): Promise<IAdminNotification> {
    try {
      const notification = await AdminNotification.create({
        type,
        title,
        message,
        severity,
        relatedEntity,
        metadata,
        isRead: false,
      });

      logger.info(`Created admin notification: ${title}`);
      return notification;
    } catch (error) {
      logger.error("Error creating admin notification:", error);
      throw error;
    }
  }

  /**
   * Create sync failure notification
   */
  async notifySyncFailure(
    entityType: string,
    entityId: string,
    error: string,
    retryCount: number,
    maxRetries: number
  ): Promise<IAdminNotification> {
    const isRetryExhausted = retryCount >= maxRetries;
    const type = isRetryExhausted ? "sync_retry_exhausted" : "sync_failure";
    const severity = isRetryExhausted ? "high" : "medium";

    const title = isRetryExhausted
      ? `Sync Failed: ${entityType} (All Retries Exhausted)`
      : `Sync Failed: ${entityType} (Retry ${retryCount}/${maxRetries})`;

    const message = isRetryExhausted
      ? `Failed to sync ${entityType} ${entityId} after ${maxRetries} attempts. Error: ${error}`
      : `Failed to sync ${entityType} ${entityId}. Will retry automatically. Error: ${error}`;

    return this.createNotification(type, title, message, severity, {
      type: entityType,
      id: entityId,
    });
  }

  /**
   * Get all notifications with pagination
   */
  async getNotifications(
    page: number = 1,
    limit: number = 20,
    filters?: {
      isRead?: boolean;
      type?: string;
      severity?: string;
    }
  ): Promise<{
    notifications: IAdminNotification[];
    total: number;
    unreadCount: number;
  }> {
    try {
      const skip = (page - 1) * limit;
      const query: any = {};

      if (filters?.isRead !== undefined) {
        query.isRead = filters.isRead;
      }
      if (filters?.type) {
        query.type = filters.type;
      }
      if (filters?.severity) {
        query.severity = filters.severity;
      }

      const [notifications, total, unreadCount] = await Promise.all([
        AdminNotification.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        AdminNotification.countDocuments(query),
        AdminNotification.countDocuments({ isRead: false }),
      ]);

      return { notifications, total, unreadCount };
    } catch (error) {
      logger.error("Error getting notifications:", error);
      throw error;
    }
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string): Promise<IAdminNotification | null> {
    try {
      const notification = await AdminNotification.findByIdAndUpdate(
        notificationId,
        {
          isRead: true,
          readAt: new Date(),
        },
        { new: true }
      );

      if (notification) {
        logger.info(`Marked notification ${notificationId} as read`);
      }

      return notification;
    } catch (error) {
      logger.error("Error marking notification as read:", error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(): Promise<number> {
    try {
      const result = await AdminNotification.updateMany(
        { isRead: false },
        {
          isRead: true,
          readAt: new Date(),
        }
      );

      logger.info(`Marked ${result.modifiedCount} notifications as read`);
      return result.modifiedCount;
    } catch (error) {
      logger.error("Error marking all notifications as read:", error);
      throw error;
    }
  }

  /**
   * Delete a notification
   */
  async deleteNotification(notificationId: string): Promise<boolean> {
    try {
      const result = await AdminNotification.findByIdAndDelete(notificationId);
      if (result) {
        logger.info(`Deleted notification ${notificationId}`);
        return true;
      }
      return false;
    } catch (error) {
      logger.error("Error deleting notification:", error);
      throw error;
    }
  }

  /**
   * Delete old notifications (cleanup)
   */
  async cleanupOldNotifications(daysOld: number = 30): Promise<number> {
    try {
      const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);

      const result = await AdminNotification.deleteMany({
        isRead: true,
        createdAt: { $lt: cutoffDate },
      });

      logger.info(`Cleaned up ${result.deletedCount} old notifications`);
      return result.deletedCount;
    } catch (error) {
      logger.error("Error cleaning up old notifications:", error);
      throw error;
    }
  }

  /**
   * Get unread count
   */
  async getUnreadCount(): Promise<number> {
    try {
      const count = await AdminNotification.countDocuments({ isRead: false });
      return count;
    } catch (error) {
      logger.error("Error getting unread count:", error);
      throw error;
    }
  }
}

