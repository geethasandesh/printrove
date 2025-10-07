import SyncQueue, { ISyncQueue } from "../models/syncQueue.model";
import { logger } from "../winston";

export class SyncQueueService {
  /**
   * Add an item to the sync queue
   */
  async addToQueue(
    entityType: ISyncQueue["entityType"],
    entityId: string,
    operation: ISyncQueue["operation"],
    data?: any
  ): Promise<ISyncQueue> {
    try {
      // Check if item already exists in queue
      const existingItem = await SyncQueue.findOne({
        entityType,
        entityId,
        status: { $in: ["pending", "processing"] },
      });

      if (existingItem) {
        logger.info(
          `Item already in queue: ${entityType} ${entityId}, updating data`
        );
        existingItem.data = data || existingItem.data;
        existingItem.operation = operation;
        await existingItem.save();
        return existingItem;
      }

      const queueItem = await SyncQueue.create({
        entityType,
        entityId,
        operation,
        data,
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
      });

      logger.info(`Added ${entityType} ${entityId} to sync queue`);
      return queueItem;
    } catch (error) {
      logger.error("Error adding item to sync queue:", error);
      throw error;
    }
  }

  /**
   * Mark an item as processing
   */
  async markAsProcessing(queueId: string): Promise<ISyncQueue | null> {
    try {
      const queueItem = await SyncQueue.findByIdAndUpdate(
        queueId,
        {
          status: "processing",
          lastAttemptAt: new Date(),
        },
        { new: true }
      );

      return queueItem;
    } catch (error) {
      logger.error("Error marking item as processing:", error);
      throw error;
    }
  }

  /**
   * Mark an item as completed
   */
  async markAsCompleted(queueId: string): Promise<ISyncQueue | null> {
    try {
      const queueItem = await SyncQueue.findByIdAndUpdate(
        queueId,
        {
          status: "completed",
        },
        { new: true }
      );

      logger.info(`Sync queue item ${queueId} completed`);
      return queueItem;
    } catch (error) {
      logger.error("Error marking item as completed:", error);
      throw error;
    }
  }

  /**
   * Mark an item as failed and schedule retry
   */
  async markAsFailed(
    queueId: string,
    error: string
  ): Promise<ISyncQueue | null> {
    try {
      const queueItem = await SyncQueue.findById(queueId);

      if (!queueItem) {
        logger.error(`Queue item ${queueId} not found`);
        return null;
      }

      queueItem.retryCount += 1;
      queueItem.lastError = error;
      queueItem.lastAttemptAt = new Date();

      // Calculate next retry time using exponential backoff
      // 1st retry: 5 minutes, 2nd: 15 minutes, 3rd: 30 minutes
      const retryDelays = [5, 15, 30]; // in minutes
      const delayMinutes = retryDelays[queueItem.retryCount - 1] || 30;
      queueItem.nextRetryAt = new Date(Date.now() + delayMinutes * 60 * 1000);

      if (queueItem.retryCount >= queueItem.maxRetries) {
        queueItem.status = "failed";
        logger.warn(
          `Sync queue item ${queueId} failed after ${queueItem.retryCount} retries`
        );
      } else {
        queueItem.status = "pending";
        logger.info(
          `Sync queue item ${queueId} will retry at ${queueItem.nextRetryAt}`
        );
      }

      await queueItem.save();
      return queueItem;
    } catch (error) {
      logger.error("Error marking item as failed:", error);
      throw error;
    }
  }

  /**
   * Get pending items ready for retry
   */
  async getPendingItems(): Promise<ISyncQueue[]> {
    try {
      const now = new Date();
      const items = await SyncQueue.find({
        status: "pending",
        $or: [{ nextRetryAt: { $lte: now } }, { nextRetryAt: { $exists: false } }],
      }).limit(50); // Process 50 items at a time

      return items;
    } catch (error) {
      logger.error("Error getting pending items:", error);
      throw error;
    }
  }

  /**
   * Get failed items (exhausted retries) and items pending retry
   */
  async getFailedItems(
    page: number = 1,
    limit: number = 10
  ): Promise<{ items: ISyncQueue[]; total: number }> {
    try {
      const skip = (page - 1) * limit;

      // Include both "failed" (exhausted retries) and "pending" (waiting for retry) items
      const [items, total] = await Promise.all([
        SyncQueue.find({ 
          status: { $in: ["failed", "pending"] },
          retryCount: { $gt: 0 } // Only show items that have been retried at least once
        })
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(limit),
        SyncQueue.countDocuments({ 
          status: { $in: ["failed", "pending"] },
          retryCount: { $gt: 0 }
        }),
      ]);

      return { items, total };
    } catch (error) {
      logger.error("Error getting failed items:", error);
      throw error;
    }
  }

  /**
   * Retry a specific failed item
   */
  async retryFailedItem(queueId: string): Promise<ISyncQueue | null> {
    try {
      const queueItem = await SyncQueue.findById(queueId);

      if (!queueItem) {
        logger.error(`Queue item ${queueId} not found`);
        return null;
      }

      // Reset retry count and status
      queueItem.status = "pending";
      queueItem.retryCount = 0;
      queueItem.nextRetryAt = new Date();
      queueItem.lastError = undefined;

      await queueItem.save();
      logger.info(`Manually retrying sync queue item ${queueId}`);

      return queueItem;
    } catch (error) {
      logger.error("Error retrying failed item:", error);
      throw error;
    }
  }

  /**
   * Delete old completed items (cleanup)
   */
  async cleanupOldItems(daysOld: number = 7): Promise<number> {
    try {
      const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);

      const result = await SyncQueue.deleteMany({
        status: "completed",
        updatedAt: { $lt: cutoffDate },
      });

      logger.info(`Cleaned up ${result.deletedCount} old sync queue items`);
      return result.deletedCount;
    } catch (error) {
      logger.error("Error cleaning up old items:", error);
      throw error;
    }
  }
}

