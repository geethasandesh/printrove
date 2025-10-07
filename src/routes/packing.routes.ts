import { Router } from "express";
import { PackingController } from "../controllers/packing.controller";

const router = Router();
const controller = new PackingController();

/**
 * @swagger
 * /packing/batches:
 *   get:
 *     summary: Get all batches ready for packing
 *     tags: [Packing]
 *     description: Retrieve all batches with "Kitting Completed" status
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of packing batches
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get("/batches", controller.getPackingBatches);

/**
 * @swagger
 * /packing/batch/{batchId}/orders:
 *   get:
 *     summary: Get all orders from a batch ready for packing
 *     tags: [Packing]
 *     description: Retrieve all orders from a batch in "Kitting Completed" status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: batchId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the batch to fetch orders for
 *     responses:
 *       200:
 *         description: Orders for the specified batch
 *       400:
 *         description: Invalid batch ID
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get("/batch/:batchId/orders", controller.getBatchOrders);

/**
 * @swagger
 * /packing/batch/{batchId}/order/{orderId}/pack:
 *   post:
 *     summary: Mark an order as packed
 *     tags: [Packing]
 *     description: Mark all items in an order as packed
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: batchId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the batch
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the order to mark as packed
 *     responses:
 *       200:
 *         description: Order successfully marked as packed
 *       400:
 *         description: Invalid batch ID or order ID
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.post(
  "/batch/:batchId/order/:orderId/pack",
  controller.markOrderAsPacked
);

/**
 * @swagger
 * /packing/batch/{batchId}/order/{orderId}/details:
 *   get:
 *     summary: Get order packing details
 *     tags: [Packing]
 *     description: Get detailed packing information for an order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: batchId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the batch
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the order to get details for
 *     responses:
 *       200:
 *         description: Order packing details
 *       400:
 *         description: Invalid batch ID or order ID
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get(
  "/batch/:batchId/order/:orderId/details",
  controller.getOrderPackingDetails
);

export default router;
