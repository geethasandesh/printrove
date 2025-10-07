import express from "express";
import { PrintConfigController } from "../../controllers/inventory/printconfig.controller";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: PrintConfig
 *   description: Print Configuration Management
 */

/**
 * @swagger
 * /inventory/print-configs:
 *   get:
 *     summary: Get paginated list of print configurations
 *     tags: [PrintConfig]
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
 *     responses:
 *       200:
 *         description: List of print configurations
 */
router.get("/", PrintConfigController.getAll);

/**
 * @swagger
 * /inventory/print-configs:
 *   post:
 *     summary: Create a new print configuration
 *     tags: [PrintConfig]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *     responses:
 *       201:
 *         description: Created print configuration
 */
router.post("/", PrintConfigController.create);

/**
 * @swagger
 * /inventory/print-configs/{id}:
 *   get:
 *     summary: Get a print configuration by ID
 *     tags: [PrintConfig]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: PrintConfig ID
 *     responses:
 *       200:
 *         description: Print configuration details
 *       404:
 *         description: Not found
 */
router.get("/:id", PrintConfigController.getById);

/**
 * @swagger
 * /inventory/print-configs/{id}:
 *   put:
 *     summary: Update a print configuration
 *     tags: [PrintConfig]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               options:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     name:
 *                       type: string
 *                     values:
 *                       type: array
 *                       items:
 *                         type: string
 *                     order:
 *                       type: number
 *               associatedProductIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Updated print configuration
 *       404:
 *         description: Not found
 */
router.put("/:id", PrintConfigController.update);

/**
 * @swagger
 * /inventory/print-configs/{id}:
 *   delete:
 *     summary: Delete a print configuration
 *     tags: [PrintConfig]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Deleted successfully
 *       404:
 *         description: Not found
 */
router.delete("/:id", PrintConfigController.delete);

export default router;
