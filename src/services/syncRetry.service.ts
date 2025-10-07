import { SyncQueueService } from "./syncQueue.service";
import { AdminNotificationService } from "./adminNotification.service";
import { VendorService } from "./vendor.service";
import { logger } from "../winston";
import Vendor from "../models/vendor.model";

export class SyncRetryService {
  private syncQueueService: SyncQueueService;
  private notificationService: AdminNotificationService;
  private vendorService: VendorService;

  constructor() {
    this.syncQueueService = new SyncQueueService();
    this.notificationService = new AdminNotificationService();
    this.vendorService = new VendorService();
  }

  /**
   * Process pending sync queue items
   */
  async processPendingItems(): Promise<void> {
    try {
      logger.info("Starting sync retry processor...");

      const pendingItems = await this.syncQueueService.getPendingItems();

      if (pendingItems.length === 0) {
        logger.info("No pending items to process");
        return;
      }

      logger.info(`Processing ${pendingItems.length} pending sync items`);

      for (const item of pendingItems) {
        try {
          await this.syncQueueService.markAsProcessing(item._id.toString());

          switch (item.entityType) {
            case "vendor":
              await this.retryVendorSync(item);
              break;
            // Add more entity types here as needed
            default:
              logger.warn(`Unknown entity type: ${item.entityType}`);
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : "Unknown error";
          logger.error(
            `Error processing sync item ${item._id}: ${errorMessage}`
          );

          // Mark as failed and schedule retry
          const updatedItem = await this.syncQueueService.markAsFailed(
            item._id.toString(),
            errorMessage
          );

          if (updatedItem) {
            // Send notification
            await this.notificationService.notifySyncFailure(
              item.entityType,
              item.entityId,
              errorMessage,
              updatedItem.retryCount,
              updatedItem.maxRetries
            );
          }
        }
      }

      logger.info("Sync retry processor completed");
    } catch (error) {
      logger.error("Error in sync retry processor:", error);
    }
  }

  /**
   * Retry vendor sync
   */
  private async retryVendorSync(item: any): Promise<void> {
    try {
      if (item.entityId === "bulk_sync") {
        // Retry bulk vendor sync
        await this.vendorService.getVendors();
      } else {
        // Retry single vendor update
        if (item.data) {
          await Vendor.findOneAndUpdate(
            { contact_id: item.data.contact_id },
            { ...item.data, syncStatus: "success", lastSyncedAt: new Date() },
            { upsert: true, new: true }
          );
        }
      }

      // Mark as completed
      await this.syncQueueService.markAsCompleted(item._id.toString());
      logger.info(`Successfully retried vendor sync for ${item.entityId}`);
    } catch (error) {
      logger.error(`Failed to retry vendor sync for ${item.entityId}:`, error);
      throw error;
    }
  }

  /**
   * Start periodic sync processor
   * Runs every 5 minutes
   */
  startPeriodicProcessor(intervalMinutes: number = 5): NodeJS.Timeout {
    logger.info(
      `Starting periodic sync processor (every ${intervalMinutes} minutes)`
    );

    const interval = setInterval(async () => {
      await this.processPendingItems();
    }, intervalMinutes * 60 * 1000);

    // Run immediately on start
    this.processPendingItems();

    return interval;
  }

  /**
   * Cleanup old completed items and notifications
   */
  async performCleanup(): Promise<void> {
    try {
      logger.info("Starting cleanup of old sync queue items and notifications");

      const [deletedQueueItems, deletedNotifications] = await Promise.all([
        this.syncQueueService.cleanupOldItems(7), // Delete items older than 7 days
        this.notificationService.cleanupOldNotifications(30), // Delete read notifications older than 30 days
      ]);

      logger.info(
        `Cleanup completed: ${deletedQueueItems} queue items, ${deletedNotifications} notifications deleted`
      );
    } catch (error) {
      logger.error("Error during cleanup:", error);
    }
  }
}

