import express from "express";
import { OrderController } from "../../controllers/orders/orders.controller";

const router = express.Router();
const controller = new OrderController();

/**
 * @swagger
 * /api/orders:
 *   get:
 *     summary: Get all orders with pagination
 *     tags: [Orders]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number (default: 1)
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Number of items per page (default: 10)
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term to filter orders
 *     responses:
 *       200:
 *         description: Success
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       placedOn:
 *                         type: string
 *                       type:
 *                         type: string
 *                       orderId:
 *                         type: string
 *                       reference:
 *                         type: string
 *                       merchant:
 *                         type: string
 *                       customerName:
 *                         type: string
 *                       shippingMode:
 *                         type: string
 *                       trackingId:
 *                         type: string
 *                       status:
 *                         type: string
 *                       estimatedDeliveryDate:
 *                         type: string
 *                 total:
 *                   type: number
 *                 page:
 *                   type: number
 *                 limit:
 *                   type: number
 *       500:
 *         description: Server error
 */
router.get("/", controller.getOrders);

export default router;
