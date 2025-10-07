import { Router } from "express";
import { MerchantPanelController } from "../controllers/merchantPanel.controller"; // Fixed import
import { authenticate } from "../middleware/auth.middleware";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: MerchantPanel
 *   description: Merchant Panel management
 */

/**
 * @swagger
 * /api/merchantPanel:
 *   post:
 *     summary: Create merchant panel settings
 *     tags: [MerchantPanel]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MerchantPanel'
 *     responses:
 *       201:
 *         description: Created
 */
router.post("/", MerchantPanelController.create);

/**
 * @swagger
 * /api/merchantPanel:
 *   get:
 *     summary: Retrieve all merchant panels with pagination
 *     tags: [MerchantPanel]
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
 *         description: Number of items per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for merchant name, email, or store name
 *     responses:
 *       200:
 *         description: Paginated list of merchant panels
 */
router.get("/", MerchantPanelController.getAll);

/**
 * @swagger
 * /api/merchantPanel/balance:
 *   get:
 *     summary: Get merchant's current credit balance
 *     tags: [MerchantPanel]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Merchant credit balance retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 balance:
 *                   type: number
 *                   example: 764
 *       401:
 *         description: Unauthorized (missing or invalid token)
 *       400:
 *         description: Bad request (e.g., merchant not found)
 */
router.get("/balance", authenticate, MerchantPanelController.getBalance);

/**
 * @swagger
 * /api/merchantPanel/{id}:
 *   get:
 *     summary: Retrieve a single merchant panel by ID
 *     tags: [MerchantPanel]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the merchant panel to retrieve
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: A single merchant panel
 */
router.get("/:id", MerchantPanelController.getById);

/**
 * @swagger
 * /api/merchantPanel/{id}:
 *   put:
 *     summary: Update a merchant panel by ID
 *     tags: [MerchantPanel]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the merchant panel to update
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/MerchantPanel'
 *     responses:
 *       200:
 *         description: Updated successfully
 */
router.put("/:id", MerchantPanelController.update);

/**
 * @swagger
 * /api/merchantPanel/{id}:
 *   delete:
 *     summary: Delete a merchant panel by ID
 *     tags: [MerchantPanel]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the merchant panel to delete
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Deleted successfully
 */
router.delete("/:id", MerchantPanelController.delete);

export default router;
