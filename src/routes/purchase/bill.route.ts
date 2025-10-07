import { Router } from "express";
import { BillController } from "../../controllers/bill.controller";

const router = Router();
const billController = new BillController();

router.post("/webhook", billController.handleWebhook);
router.get("/", billController.getBills);

/**
 * @swagger
 * /api/purchase/bills:
 *   post:
 *     summary: Create a new bill
 *     tags: [Bills]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - vendorId
 *               - items
 *             properties:
 *               vendorId:
 *                 type: string
 *                 description: The ID of the vendor
 *               purchaseOrders:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array of purchase order IDs
 *               reference:
 *                 type: string
 *                 description: Reference number for the bill
 *               billDate:
 *                 type: string
 *                 format: date-time
 *                 description: Date of the bill
 *               dueDate:
 *                 type: string
 *                 format: date-time
 *                 description: Due date for the bill
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - productId
 *                     - quantity
 *                     - rate
 *                   properties:
 *                     id:
 *                       type: string
 *                     productId:
 *                       type: string
 *                     quantity:
 *                       type: string
 *                     rate:
 *                       type: string
 *                     amount:
 *                       type: string
 *     responses:
 *       201:
 *         description: Bill created successfully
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
 *                     bill_id:
 *                       type: string
 *                     bill_number:
 *                       type: string
 *                     vendor_name:
 *                       type: string
 *                     status:
 *                       type: string
 *                     total:
 *                       type: number
 *       400:
 *         description: Invalid request data
 *       500:
 *         description: Server error
 */
router.post("/", billController.createBill);

/**
 * @swagger
 * /purchase/bills/all:
 *   get:
 *     summary: Get all bills without pagination
 *     tags: [Bills]
 *     responses:
 *       200:
 *         description: List of all bills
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
 *                       bill_id:
 *                         type: string
 *                       date:
 *                         type: string
 *                       bill_number:
 *                         type: string
 *                       reference_number:
 *                         type: string
 *                       vendor_id:
 *                         type: string
 *                       vendor_name:
 *                         type: string
 *                       status:
 *                         type: string
 *                       total:
 *                         type: number
 *                       line_items:
 *                         type: array
 *                         items:
 *                           type: object
 *                           properties:
 *                             item_id:
 *                               type: string
 *                             line_item_id:
 *                               type: string
 *                             name:
 *                               type: string
 *                             rate:
 *                               type: number
 *                             quantity:
 *                               type: number
 *                             item_total:
 *                               type: number
 *       500:
 *         description: Server error
 */
router.get("/all", billController.getAllBills);

/**
 * @swagger
 * /api/purchase/bills/{id}:
 *   get:
 *     summary: Get bill by ID
 *     tags: [Bills]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: The bill ID
 *     responses:
 *       200:
 *         description: Bill details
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
 *                     bill_id:
 *                       type: string
 *                     date:
 *                       type: string
 *                     bill_number:
 *                       type: string
 *                     reference_number:
 *                       type: string
 *                     vendor_id:
 *                       type: string
 *                     vendor_name:
 *                       type: string
 *                     status:
 *                       type: string
 *                     total:
 *                       type: number
 *                     currency_code:
 *                       type: string
 *                     currency_symbol:
 *                       type: string
 *                     sub_total:
 *                       type: number
 *                     tax_total:
 *                       type: number
 *                     line_items:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           item_id:
 *                             type: string
 *                           line_item_id:
 *                             type: string
 *                           name:
 *                             type: string
 *                           rate:
 *                             type: number
 *                           quantity:
 *                             type: number
 *                           item_total:
 *                             type: number
 *                     notes:
 *                       type: string
 *                     terms:
 *                       type: string
 *       404:
 *         description: Bill not found
 *       500:
 *         description: Server error
 */
router.get("/:id", billController.getBillById);

/**
 * @swagger
 * /api/purchase/bills/by-vendor-bill/{vendorBillNumber}:
 *   get:
 *     summary: Find purchase receives by vendor bill number and optionally vendor ID
 *     tags: [Bills]
 *     parameters:
 *       - in: path
 *         name: vendorBillNumber
 *         required: true
 *         schema:
 *           type: string
 *         description: The vendor bill number to search for
 *       - in: query
 *         name: vendorId
 *         required: false
 *         schema:
 *           type: string
 *         description: Optional vendor ID to filter results
 *     responses:
 *       200:
 *         description: List of purchase receives matching the vendor bill number and vendor ID if provided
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
 *                       purchaseReceiveId:
 *                         type: string
 *                       id:
 *                         type: string
 *                       vendorBillNumber:
 *                         type: string
 *                       vendorId:
 *                         type: string
 *                       poId:
 *                         type: string
 *                       poNumber:
 *                         type: string
 *                       receiveDate:
 *                         type: string
 *                         format: date-time
 *                       status:
 *                         type: string
 *                       itemCount:
 *                         type: number
 *                       totalReceived:
 *                         type: number
 *       400:
 *         description: Missing vendor bill number
 *       500:
 *         description: Server error
 */
router.get(
  "/by-vendor-bill/:vendorBillNumber",
  billController.getByVendorBillNumber
);

export default router;
