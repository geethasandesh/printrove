import { Router } from "express";
import { PurchaseReceiveController } from "../../controllers/purchase-receive.controller";

const router = Router();
const receiveController = new PurchaseReceiveController();

/**
 * @swagger
 * components:
 *   schemas:
 *     PurchaseReceive:
 *       type: object
 *       required:
 *         - vendor_id
 *         - date
 *         - bill_number
 *         - packages_count
 *         - shipping_company
 *         - tracking_number
 *         - line_items
 *       properties:
 *         vendor_id:
 *           type: string
 *           description: ID of the vendor
 *         date:
 *           type: string
 *           format: date
 *           description: Date of the receive
 *         bill_number:
 *           type: string
 *           description: Bill number
 *         packages_count:
 *           type: number
 *           description: Number of packages
 *         shipping_company:
 *           type: string
 *           description: Name of the shipping company
 *         tracking_number:
 *           type: string
 *           description: Tracking number
 *         line_items:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               product_id:
 *                 type: string
 *               received_qty:
 *                 type: number
 *               rejected_qty:
 *                 type: number
 */

/**
 * @swagger
 * /purchase/receive:
 *   post:
 *     summary: Create a new purchase receive entry
 *     tags: [Purchase Receives]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PurchaseReceive'
 *     responses:
 *       201:
 *         description: Purchase receive created successfully
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/", receiveController.createPurchaseReceive);

/**
 * @swagger
 * /purchase/receive:
 *   get:
 *     summary: Get all purchase receives with pagination
 *     tags: [Purchase Receives]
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
 *         description: Search term for bill number, shipping company, or tracking number
 *     responses:
 *       200:
 *         description: List of purchase receives
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       date:
 *                         type: string
 *                       bill_number:
 *                         type: string
 *                       vendor_name:
 *                         type: string
 *                       po_number:
 *                         type: string
 *                       status:
 *                         type: string
 *                       packages_count:
 *                         type: number
 *                 total:
 *                   type: number
 *                 page:
 *                   type: number
 *                 limit:
 *                   type: number
 *                 pages:
 *                   type: number
 *       500:
 *         description: Server error
 */
router.get("/", receiveController.getAllPurchaseReceives);

/**
 * @swagger
 * /purchase/receive/{id}:
 *   get:
 *     summary: Get purchase receive by ID
 *     tags: [Purchase Receives]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Purchase Receive ID
 *     responses:
 *       200:
 *         description: Purchase receive details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PurchaseReceive'
 *       404:
 *         description: Purchase receive not found
 *       500:
 *         description: Server error
 */
router.get("/:id", receiveController.getPurchaseReceiveById);

export default router;
