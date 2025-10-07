import { Router } from "express";
import { PlanningController } from "../controllers/planning.controller";

const router = Router();
const controller = new PlanningController();

/**
 * @swagger
 * /production/planning/order/{orderId}:
 *   get:
 *     summary: Get planning records by order ID
 *     tags: [Planning]
 *     description: Retrieve all planning records associated with a specific order
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *         description: Order ID to fetch planning records for
 *     responses:
 *       200:
 *         description: A list of planning records for the specified order
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       uid:
 *                         type: string
 *                         description: Unique identifier for the planning record
 *                         example: "ORD000044-1-1"
 *                       product:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: string
 *                             description: Product ID
 *                             example: "6846f5ada194180caf640b64"
 *                           name:
 *                             type: string
 *                             description: Product name
 *                             example: "White hoodie"
 *                           sku:
 *                             type: string
 *                             description: Product SKU
 *                             example: "WHT-M-001"
 *                       planningStatus:
 *                         type: string
 *                         description: Current status of the planning record
 *                         example: "Kiting"
 *                         enum: ["Received", "Picking", "Printing", "Preview", "QC", "Kiting", "Packing", "Dispatch"]
 *                       binNumber:
 *                         type: string
 *                         description: Bin number (if assigned)
 *                         example: "B#000123"
 *       400:
 *         description: Missing order ID parameter
 *       404:
 *         description: No planning records found for this order
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.get("/order/:orderId", controller.getPlanningByOrderId);

/**
 * @swagger
 * /production/planning/order-details/{uid}:
 *   get:
 *     summary: Get detailed order and planning data by UID
 *     tags: [Planning]
 *     description: Returns planning + order + (optional) preview status data for a specific UID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: uid
 *         required: true
 *         schema:
 *           type: string
 *         description: Unique UID for planning
 *     responses:
 *       200:
 *         description: Returns planning and order details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     planning:
 *                       type: object
 *                     order:
 *                       type: object
 *                     previewStatus:
 *                       type: object
 *                       nullable: true
 *       404:
 *         description: UID not found
 *       500:
 *         description: Server error
 */
router.get("/order-details/:uid", controller.getOrderDetailsByUID);

// Existing routes
router.get("/", controller.getPlanningRecords);
router.patch("/:id/status", controller.updatePlanningStatus);
router.delete("/:id", controller.deletePlanning);

export default router;
