import { Router } from "express";
import { SyncQueueController } from "../controllers/syncQueue.controller";

const router = Router();
const syncQueueController = new SyncQueueController();

/**
 * @swagger
 * /sync-queue/pending:
 *   get:
 *     summary: Get pending sync queue items
 *     tags: [Sync Queue]
 *     responses:
 *       200:
 *         description: List of pending sync items
 */
router.get("/pending", syncQueueController.getPendingItems);

/**
 * @swagger
 * /sync-queue/failed:
 *   get:
 *     summary: Get failed sync queue items with pagination
 *     tags: [Sync Queue]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Items per page
 *     responses:
 *       200:
 *         description: List of failed sync items
 */
router.get("/failed", syncQueueController.getFailedItems);

/**
 * @swagger
 * /sync-queue/retry/{id}:
 *   post:
 *     summary: Retry a specific failed sync item
 *     tags: [Sync Queue]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Sync queue item ID
 *     responses:
 *       200:
 *         description: Item queued for retry
 *       404:
 *         description: Sync queue item not found
 */
router.post("/retry/:id", syncQueueController.retryFailedItem);

/**
 * @swagger
 * /sync-queue/process:
 *   post:
 *     summary: Manually trigger sync processor
 *     tags: [Sync Queue]
 *     responses:
 *       200:
 *         description: Sync processor triggered
 */
router.post("/process", syncQueueController.triggerSyncProcessor);

/**
 * @swagger
 * /sync-queue/cleanup:
 *   post:
 *     summary: Manually trigger cleanup of old items
 *     tags: [Sync Queue]
 *     responses:
 *       200:
 *         description: Cleanup completed
 */
router.post("/cleanup", syncQueueController.triggerCleanup);

export default router;

