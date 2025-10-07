import { Request, Response } from "express";
import { SyncQueueService } from "../services/syncQueue.service";
import { SyncRetryService } from "../services/syncRetry.service";
import { asyncHandler } from "../middleware/async.handler";
import { logger } from "../winston";

export class SyncQueueController {
  private syncQueueService: SyncQueueService;
  private syncRetryService: SyncRetryService;

  constructor() {
    this.syncQueueService = new SyncQueueService();
    this.syncRetryService = new SyncRetryService();
  }

  /**
   * Get pending sync queue items
   */
  getPendingItems = asyncHandler(async (req: Request, res: Response) => {
    const items = await this.syncQueueService.getPendingItems();

    res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  });

  /**
   * Get failed sync queue items with pagination
   */
  getFailedItems = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const result = await this.syncQueueService.getFailedItems(page, limit);

    res.status(200).json({
      success: true,
      ...result,
      page,
      limit,
      pages: Math.ceil(result.total / limit),
    });
  });

  /**
   * Retry a specific failed item
   */
  retryFailedItem = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    const item = await this.syncQueueService.retryFailedItem(id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Sync queue item not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Item queued for retry",
      data: item,
    });
  });

  /**
   * Manually trigger sync processor
   */
  triggerSyncProcessor = asyncHandler(async (req: Request, res: Response) => {
    // Run processor asynchronously
    this.syncRetryService.processPendingItems().catch((error) => {
      logger.error("Error in manual sync processor trigger:", error);
    });

    res.status(200).json({
      success: true,
      message: "Sync processor triggered",
    });
  });

  /**
   * Manually trigger cleanup
   */
  triggerCleanup = asyncHandler(async (req: Request, res: Response) => {
    await this.syncRetryService.performCleanup();

    res.status(200).json({
      success: true,
      message: "Cleanup completed",
    });
  });
}

