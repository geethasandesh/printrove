import { Router } from "express";
import { VendorController } from "../../controllers/vendor.controller";

const router = Router();
const vendorController = new VendorController();

/**
 * @swagger
 * /purchase/vendor/webhook:
 *   post:
 *     summary: Webhook endpoint for receiving vendor data
 *     tags: [Vendors]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Vendor'
 *     responses:
 *       200:
 *         description: Vendor data processed successfully
 *       400:
 *         description: Invalid request payload
 *       500:
 *         description: Server error
 */
router.post("/webhook", vendorController.handleWebhook);

/**
 * @swagger
 * /purchase/vendor/sync:
 *   get:
 *     summary: Fetch vendors from Zoho API and sync to database
 *     tags: [Vendors]
 *     responses:
 *       200:
 *         description: Vendors fetched and synced successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 count:
 *                   type: integer
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *       500:
 *         description: Server error
 */
router.get("/sync", vendorController.fetchVendorsFromZoho);

/**
 * @swagger
 * /purchase/vendor/all:
 *   get:
 *     summary: Get all vendors without pagination
 *     tags: [Vendors]
 *     responses:
 *       200:
 *         description: List of all vendors
 */
router.get("/all", vendorController.getAllVendorsWithoutPagination);

/**
 * @swagger
 * /purchase/vendor:
 *   get:
 *     summary: Get paginated list of vendors
 *     tags: [Vendors]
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
 *         description: Search term for vendor name, company, email or phone
 */
router.get("/", vendorController.getAllVendors);

/**
 * @swagger
 * /purchase/vendor/{id}:
 *   get:
 *     summary: Get vendor by ID
 *     tags: [Vendors]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Vendor ID
 */
router.get("/:id", vendorController.getVendorById);

export default router;
