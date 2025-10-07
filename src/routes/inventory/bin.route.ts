import express from "express";
import { BinController } from "../../controllers/inventory/bin.controller";
const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Bin
 *   description: Bin Management for Inventory
 */

/**
 * @swagger
 * /inventory/bins:
 *   get:
 *     summary: Get paginated list of bins
 *     tags: [Bin]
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
 *         description: List of bins
 */
router.get("/", BinController.getAll);

/**
 * @swagger
 * /inventory/bins:
 *   post:
 *     summary: Create a new bin
 *     tags: [Bin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - category
 *             properties:
 *               name:
 *                 type: string
 *               category:
 *                 type: string
 *     responses:
 *       201:
 *         description: Created bin
 */
router.post("/", BinController.create);

/**
 * @swagger
 * /inventory/bins/all:
 *   get:
 *     summary: Get all bins without pagination
 *     tags: [Bin]
 *     responses:
 *       200:
 *         description: Complete list of all bins
 */
router.get("/all", BinController.getAllNoPagination);

/**
 * @swagger
 * /inventory/bins/{id}:
 *   get:
 *     summary: Get a bin by ID
 *     tags: [Bin]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Bin ID
 *     responses:
 *       200:
 *         description: Bin details
 *       404:
 *         description: Not found
 */
router.get("/:id", BinController.getById);

/**
 * @swagger
 * /inventory/bins/{id}:
 *   put:
 *     summary: Update a bin
 *     tags: [Bin]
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
 *               category:
 *                 type: string
 *     responses:
 *       200:
 *         description: Updated bin
 *       404:
 *         description: Not found
 */
router.put("/:id", BinController.update);

/**
 * @swagger
 * /inventory/bins/{id}:
 *   delete:
 *     summary: Delete a bin
 *     tags: [Bin]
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
router.delete("/:id", BinController.delete);

/**
 * @swagger
 * /inventory/bins/product/{productId}:
 *   get:
 *     summary: Find bins containing a specific product
 *     tags: [Bin]
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: string
 *         description: Product ID
 *     responses:
 *       200:
 *         description: List of bins containing the product with stock quantities
 *       400:
 *         description: Invalid product ID
 *       500:
 *         description: Server error
 */
router.get("/product/:productId", BinController.findBinsByProductId);

export default router;
