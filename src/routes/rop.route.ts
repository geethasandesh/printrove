import { Router } from "express";
import { ROPController } from "../controllers/rop.controller";

const router = Router();
const ropController = new ROPController();

/**
 * @swagger
 * /rop/calculate:
 *   post:
 *     summary: Calculate ROP for all products
 *     tags: [ROP]
 *     responses:
 *       200:
 *         description: ROP calculated successfully
 */
router.post("/calculate", ropController.calculateROPForAll);

/**
 * @swagger
 * /rop/to-order:
 *   get:
 *     summary: Get products that need reordering (below ROP)
 *     tags: [ROP]
 *     responses:
 *       200:
 *         description: List of products to order
 */
router.get("/to-order", ropController.getProductsToOrder);

/**
 * @swagger
 * /rop/pending:
 *   get:
 *     summary: Get pending ROP orders with pagination
 *     tags: [ROP]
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
 *         description: List of pending ROP orders
 */
router.get("/pending", ropController.getPendingROPOrders);

/**
 * @swagger
 * /rop/{id}/quantity:
 *   patch:
 *     summary: Update ROP order quantity (manual adjustment)
 *     tags: [ROP]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ROP order ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               adjustedQuantity:
 *                 type: number
 *     responses:
 *       200:
 *         description: Quantity updated successfully
 */
router.patch("/:id/quantity", ropController.updateROPOrderQuantity);

/**
 * @swagger
 * /rop/{id}/vendor-split:
 *   patch:
 *     summary: Update vendor split allocation
 *     tags: [ROP]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ROP order ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               vendorSplits:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     vendorId:
 *                       type: string
 *                     vendorName:
 *                       type: string
 *                     quantity:
 *                       type: number
 *                     rate:
 *                       type: number
 *     responses:
 *       200:
 *         description: Vendor splits updated successfully
 */
router.patch("/:id/vendor-split", ropController.updateVendorSplit);

/**
 * @swagger
 * /rop/create-pos:
 *   post:
 *     summary: Create draft POs from selected ROP items
 *     tags: [ROP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               ropOrderIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Draft POs created successfully
 */
router.post("/create-pos", ropController.createPOsFromROP);

/**
 * @swagger
 * /rop/record-sales:
 *   post:
 *     summary: Record sales data manually
 *     tags: [ROP]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               sku:
 *                 type: string
 *               productId:
 *                 type: string
 *               variantKey:
 *                 type: string
 *               quantity:
 *                 type: number
 *               date:
 *                 type: string
 *               source:
 *                 type: string
 *               orderId:
 *                 type: string
 *     responses:
 *       201:
 *         description: Sales data recorded successfully
 */
router.post("/record-sales", ropController.recordSalesData);

export default router;

