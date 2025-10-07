import { Router } from "express";
import { ProductItemController } from "../../controllers/productItem.controller";

const router = Router();
const productItemController = new ProductItemController();

/**
 * @swagger
 * /product-items/webhook:
 *   post:
 *     summary: Webhook endpoint for receiving item updates from Zoho Books
 *     tags: [ProductItems]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ProductItem'
 *     responses:
 *       200:
 *         description: Item processed successfully
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/webhook", productItemController.handleWebhook);

/**
 * @swagger
 * /product-items:
 *   get:
 *     summary: Get paginated list of items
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
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for item name, SKU or status
 */
router.get("/", productItemController.getAllProductItems);

/**
 * @swagger
 * /purchase/product/all:
 *   get:
 *     summary: Get all product items without pagination
 *     tags: [Products]
 *     responses:
 *       200:
 *         description: List of all product items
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
 *                       item_id:
 *                         type: string
 *                       name:
 *                         type: string
 *                       sku:
 *                         type: string
 *                       rate:
 *                         type: number
 *                       status:
 *                         type: string
 *       500:
 *         description: Server error
 */
router.get("/all", productItemController.getAllProductItemsWithoutPagination);

export default router;
