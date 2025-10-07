import { Router } from "express";
import { PurchaseOrderController } from "../../controllers/purchase-order.controller";

const router = Router();
const poController = new PurchaseOrderController();

/**
 * @swagger
 * /purchase-orders/webhook:
 *   post:
 *     summary: Webhook endpoint for receiving purchase orders
 *     tags: [PurchaseOrders]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PurchaseOrder'
 *     responses:
 *       200:
 *         description: Purchase order processed successfully
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/webhook", poController.handleWebhook);

/**
 * @swagger
 * /purchase-orders:
 *   get:
 *     summary: Get paginated list of purchase orders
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
 *         description: Search term for PO number, reference, vendor or status
 */
router.get("/", poController.getAllPurchaseOrders);

/**
 * @swagger
 * /purchase-orders:
 *   post:
 *     summary: Create a new purchase order
 *     tags: [PurchaseOrders]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - vendorId
 *             properties:
 *               vendorId:
 *                 type: string
 *               poNumber:
 *                 type: string
 *               reference:
 *                 type: string
 *               date:
 *                 type: string
 *               expectedDeliveryDate:
 *                 type: string
 *               address:
 *                 type: string
 *               items:
 *                 type: array
 *     responses:
 *       201:
 *         description: Purchase order created successfully
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/", poController.createPurchaseOrder);

/**
 * @swagger
 * /purchase/po/all:
 *   get:
 *     summary: Get all purchase orders without pagination
 *     tags: [Purchase Orders]
 *     responses:
 *       200:
 *         description: List of all purchase orders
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
 *                       date:
 *                         type: string
 *                       purchaseorder_number:
 *                         type: string
 *                       reference_number:
 *                         type: string
 *                       vendor_name:
 *                         type: string
 *                       status:
 *                         type: string
 *                       total:
 *                         type: number
 *       500:
 *         description: Server error
 */
router.get("/all", poController.getAllPurchaseOrdersWithoutPagination);

/**
 * @swagger
 * /purchase/po/{id}:
 *   get:
 *     summary: Get purchase order by ID
 *     tags: [Purchase Orders]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Purchase Order ID
 *     responses:
 *       200:
 *         description: Purchase order details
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
 *                     id:
 *                       type: string
 *                     date:
 *                       type: string
 *                     purchaseorder_number:
 *                       type: string
 *                     reference_number:
 *                       type: string
 *                     vendor_name:
 *                       type: string
 *                     status:
 *                       type: string
 *                     total:
 *                       type: number
 *                     line_items:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           item_id:
 *                             type: string
 *                           name:
 *                             type: string
 *                           quantity:
 *                             type: number
 *                           rate:
 *                             type: number
 *                           item_total:
 *                             type: number
 *       404:
 *         description: Purchase order not found
 *       500:
 *         description: Server error
 */
router.get("/:id", poController.getPurchaseOrderById);

router.post("/orders/:id/open", poController.markPurchaseOrderAsOpen);

/**
 * @swagger
 * /purchase/po/download:
 *   post:
 *     summary: Download purchase order PDFs
 *     tags: [Purchase Orders]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - poIds
 *             properties:
 *               poIds:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: List of purchase order IDs to download
 *     responses:
 *       200:
 *         description: PDF file or ZIP file containing PDFs
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Invalid request
 *       404:
 *         description: One or more purchase orders not found
 *       500:
 *         description: Server error
 */
router.post("/download", poController.downloadPurchaseOrdersPDF);

export default router;
