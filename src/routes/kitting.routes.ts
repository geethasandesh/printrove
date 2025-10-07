import { Router } from "express";
import { KittingController } from "../controllers/kitting.controller";

const router = Router();
const controller = new KittingController();

/**
 * @swagger
 * /kitting/batches:
 *   get:
 *     summary: Get all kitting batches
 *     tags: [Kitting]
 *     description: Retrieve all batches with planning records in QC or Kitting status
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of kitting batches
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get("/batches", controller.getKittingBatches);

/**
 * @swagger
 * /kitting/batch/{batchId}/planning-records:
 *   get:
 *     summary: Get planning records for a specific batch
 *     tags: [Kitting]
 *     description: Retrieve all planning records associated with a specific batch in QC or Kitting status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: batchId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the batch to fetch planning records for
 *     responses:
 *       200:
 *         description: Planning records for the specified batch
 *       400:
 *         description: Invalid batch ID
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get(
  "/batch/:batchId/planning-records",

  controller.getBatchPlanningRecords
);

/**
 * @swagger
 * /kitting/batch/{batchId}/complete:
 *   post:
 *     summary: Mark a batch as kitting completed
 *     tags: [Kitting]
 *     description: Mark a batch as "Kitting Completed" and move its planning records to Packing status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: batchId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the batch to mark as completed
 *     responses:
 *       200:
 *         description: Batch successfully marked as completed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: "Batch marked as Kitting Completed and planning records moved to Packing"
 *                 data:
 *                   type: object
 *                   description: The updated batch information
 *       400:
 *         description: Invalid batch ID or batch has records still in Kitting status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: "Cannot mark batch as completed. 5 records still in Kitting status"
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.post("/batch/:batchId/complete", controller.markBatchAsKittingCompleted);

export default router;
