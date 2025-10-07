import { Router } from "express";
import { VendorCreditController } from "../../controllers/vendor-credit.controller";

const router = Router();
const vendorCreditController = new VendorCreditController();

/**
 * @swagger
 * /vendor-credits/webhook:
 *   post:
 *     summary: Webhook endpoint for receiving vendor credits
 *     tags: [VendorCredits]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VendorCredit'
 *     responses:
 *       200:
 *         description: Vendor credit processed successfully
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/webhook", vendorCreditController.handleWebhook);

/**
 * @swagger
 * /vendor-credits:
 *   get:
 *     summary: Get paginated list of vendor credits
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
 *         description: Search term for vendor credit number, reference, vendor or status
 *       - in: query
 *         name: days
 *         schema:
 *           type: integer
 *         description: Filter by last N days (e.g., 30 for last 30 days)
 */
router.get("/", vendorCreditController.getAllVendorCredits);

/**
 * @swagger
 * /vendor-credits/date-range/{days}:
 *   get:
 *     summary: Get vendor credits for a specific date range
 *     tags: [VendorCredits]
 *     parameters:
 *       - in: path
 *         name: days
 *         required: true
 *         schema:
 *           type: integer
 *         description: Number of days to look back from today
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
 *         description: Vendor credits retrieved successfully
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
 *                     $ref: '#/components/schemas/VendorCredit'
 *                 total:
 *                   type: number
 *                 page:
 *                   type: number
 *                 limit:
 *                   type: number
 *                 pages:
 *                   type: number
 *                 filters:
 *                   type: object
 *                   properties:
 *                     days:
 *                       type: number
 *                     dateRange:
 *                       type: string
 *       400:
 *         description: Invalid days parameter
 *       500:
 *         description: Server error
 */
router.get(
  "/date-range/:days",
  vendorCreditController.getVendorCreditsByDateRange
);

/**
 * @swagger
 * /vendor-credits/{id}:
 *   get:
 *     summary: Get vendor credit by ID
 *     tags: [VendorCredits]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Vendor credit ID
 *     responses:
 *       200:
 *         description: Vendor credit found
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/VendorCredit'
 *       404:
 *         description: Vendor credit not found
 *       500:
 *         description: Server error
 */
router.get("/:id", vendorCreditController.getVendorCreditById);

/**
 * @swagger
 * /vendor-credits:
 *   post:
 *     summary: Create a new vendor credit
 *     tags: [VendorCredits]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - vendor_id
 *               - date
 *               - reference_number
 *               - line_items
 *             properties:
 *               vendor_id:
 *                 type: string
 *                 description: Vendor ID from the vendor selection
 *               date:
 *                 type: string
 *                 format: date
 *                 description: Date of the vendor credit
 *               reference_number:
 *                 type: string
 *                 description: Purchase bill reference number
 *               line_items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - item_id
 *                     - quantity
 *                     - rate
 *                   properties:
 *                     item_id:
 *                       type: string
 *                       description: Product item ID
 *                     quantity:
 *                       type: number
 *                       description: Quantity of items
 *                     rate:
 *                       type: number
 *                       description: Rate per item
 *     responses:
 *       201:
 *         description: Vendor credit created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/VendorCredit'
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/", vendorCreditController.createVendorCredit);

/**
 * @swagger
 * /vendor-credits/draft:
 *   post:
 *     summary: Save a draft vendor credit
 *     tags: [VendorCredits]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - vendor_id
 *             properties:
 *               vendor_id:
 *                 type: string
 *                 description: Vendor ID (required)
 *               reference_number:
 *                 type: string
 *                 description: Vendor credit reference number (optional)
 *               purchase_bill_reference:
 *                 type: string
 *                 description: Purchase bill reference number (optional)
 *               date:
 *                 type: string
 *                 format: date
 *                 description: Date (optional, defaults to current date)
 *               line_items:
 *                 type: array
 *                 description: Line items (optional)
 *                 items:
 *                   type: object
 *                   properties:
 *                     item_id:
 *                       type: string
 *                       description: Product item ID
 *                     quantity:
 *                       type: number
 *                       description: Quantity of items
 *                     rate:
 *                       type: number
 *                       description: Rate per item
 *     responses:
 *       201:
 *         description: Draft vendor credit saved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/VendorCredit'
 *                 message:
 *                   type: string
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/draft", vendorCreditController.saveDraftVendorCredit);

/**
 * @swagger
 * /vendor-credits/{id}/status:
 *   put:
 *     summary: Update vendor credit status
 *     tags: [VendorCredits]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Vendor credit ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [draft, active]
 *                 description: New status for the vendor credit
 *     responses:
 *       200:
 *         description: Vendor credit status updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/VendorCredit'
 *                 message:
 *                   type: string
 *       400:
 *         description: Invalid status value
 *       404:
 *         description: Vendor credit not found
 *       500:
 *         description: Server error
 */
router.put("/:id/status", vendorCreditController.updateVendorCreditStatus);

/**
 * @swagger
 * /vendor-credits/{id}/complete:
 *   put:
 *     summary: Complete a draft vendor credit
 *     tags: [VendorCredits]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Vendor credit ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reference_number:
 *                 type: string
 *                 description: Vendor credit reference number
 *               purchase_bill_reference:
 *                 type: string
 *                 description: Purchase bill reference number
 *               date:
 *                 type: string
 *                 format: date
 *                 description: Date of the vendor credit
 *               line_items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - item_id
 *                     - quantity
 *                     - rate
 *                   properties:
 *                     item_id:
 *                       type: string
 *                       description: Product item ID
 *                     quantity:
 *                       type: number
 *                       description: Quantity of items
 *                     rate:
 *                       type: number
 *                       description: Rate per item
 *     responses:
 *       200:
 *         description: Draft vendor credit completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/VendorCredit'
 *                 message:
 *                   type: string
 *       400:
 *         description: Invalid data or vendor credit is not a draft
 *       404:
 *         description: Vendor credit not found
 *       500:
 *         description: Server error
 */
router.put("/:id/complete", vendorCreditController.completeDraftVendorCredit);

/**
 * @swagger
 * /vendor-credits/{id}:
 *   put:
 *     summary: Edit a vendor credit
 *     tags: [VendorCredits]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Vendor credit ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reference_number:
 *                 type: string
 *               purchase_bill_reference:
 *                 type: string
 *               date:
 *                 type: string
 *                 format: date
 *               notes:
 *                 type: string
 *               line_items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [item_id, quantity, rate]
 *                   properties:
 *                     item_id:
 *                       type: string
 *                     quantity:
 *                       type: number
 *                     rate:
 *                       type: number
 *     responses:
 *       200:
 *         description: Vendor credit updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/VendorCredit'
 *                 message:
 *                   type: string
 *       404:
 *         description: Vendor credit not found
 *       500:
 *         description: Server error
 */
router.put("/:id", vendorCreditController.updateVendorCredit);

/**
 * @swagger
 * /vendor-credits/{id}:
 *   delete:
 *     summary: Delete a vendor credit
 *     tags: [VendorCredits]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Vendor credit ID
 *     responses:
 *       200:
 *         description: Vendor credit deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       404:
 *         description: Vendor credit not found
 *       500:
 *         description: Server error
 */
router.delete("/:id", vendorCreditController.deleteVendorCredit);

export default router;
