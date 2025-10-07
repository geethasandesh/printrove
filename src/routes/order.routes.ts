import { Router } from "express";
import { OrderController } from "../controllers/order.controller";


const router = Router();
const controller = new OrderController();

/**
 * @swagger
 * /order/all:
 *   get:
 *     summary: Get all orders without pagination
 *     tags: [Orders]
 *     description: Retrieve a complete list of all orders in the system

 *     responses:
 *       200:
 *         description: A list of all orders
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
 *                     $ref: '#/components/schemas/Order'
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.get("/all", controller.getAllOrders);

/**
 * @swagger
 * /order:
 *   get:
 *     summary: Get paginated orders
 *     tags: [Orders]
 *     description: Retrieve a paginated list of orders with optional filtering

 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of items per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for filtering orders
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Pending, Processing, Completed, Cancelled]
 *         description: Filter by order status
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter orders created on or after this date (YYYY-MM-DD)
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter orders created on or before this date (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: A paginated list of orders
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     orders:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Order'
 *                     pagination:
 *                       $ref: '#/components/schemas/Pagination'
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.get("/", controller.getOrders);

/**
 * @swagger
 * /order/{id}:
 *   get:
 *     summary: Get order by ID
 *     tags: [Orders]
 *     description: Retrieve detailed information about a specific order

 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Order ID
 *     responses:
 *       200:
 *         description: Order details
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/Order'
 *       401:
 *         description: Unauthorized - Authentication required
 *       404:
 *         description: Order not found
 *       500:
 *         description: Server error
 */
router.get("/:id", controller.getOrderById);

router.post("/", controller.createOrder);
router.patch("/:id/status", controller.updateOrderStatus);
router.delete("/:id", controller.deleteOrder);

/**
 * @swagger
 * /order/{id}/packing-status:
 *   get:
 *     summary: Check if all products are packed
 *     tags: [Orders]
 *     description: Check if all products in an order are packed and ready for fulfillment

 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Order ID
 *     responses:
 *       200:
 *         description: Packing status information
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.get("/:id/packing-status", controller.checkOrderPackingStatus);

/**
 * @swagger
 * /order/{id}/fulfill:
 *   post:
 *     summary: Mark order as fulfilled
 *     tags: [Orders]
 *     description: Mark an order as fulfilled and update all planning records

 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Order ID
 *     responses:
 *       200:
 *         description: Order successfully marked as fulfilled
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.post("/:id/fulfill", controller.markOrderAsFulfilled);

/**
 * @swagger
 * /order/{id}/pragma:
 *   post:
 *     summary: Update order with Pragma data
 *     tags: [Orders]
 *     description: Store Pragma order data in an order record

 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Order ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Pragma order data
 *     responses:
 *       200:
 *         description: Order successfully updated with Pragma data
 *       400:
 *         description: Bad request - Missing order ID or Pragma data
 *       401:
 *         description: Unauthorized - Authentication required
 *       404:
 *         description: Order not found
 *       500:
 *         description: Server error
 */
router.post("/:id/pragma", controller.updateOrderWithPragmaData);

/**
 * @swagger
 * /order/webhook/pragma:
 *   post:
 *     summary: Pragma webhook endpoint
 *     tags: [Orders]
 *     description: Endpoint for receiving webhook callbacks from Pragma
 *     security: []  # No auth required for webhooks
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Webhook received (will always return 200 to prevent retries)
 */
router.post("/webhook/pragma/:id", controller.handlePragmaWebhook);

export default router;
