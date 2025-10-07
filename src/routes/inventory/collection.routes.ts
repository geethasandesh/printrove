import express from "express";
import { CollectionController } from "../../controllers/collection.controller";
const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Collections
 *   description: Collection Management
 */

/**
 * @swagger
 * /inventory/collections:
 *   get:
 *     summary: Get paginated list of collections
 *     tags: [Collections]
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
 *         description: Search by name
 *     responses:
 *       200:
 *         description: List of collections
 */
router.get("/", CollectionController.getAll);

/**
 * @swagger
 * /inventory/collections:
 *   post:
 *     summary: Create a new collection
 *     tags: [Collections]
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
 *               type:
 *                 type: string
 *                 enum: [LISTED, UNLISTED]
 *               description:
 *                 type: string
 *               productIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Created collection
 */
router.post("/", CollectionController.create);

/**
 * @swagger
 * /inventory/collections/{id}:
 *   get:
 *     summary: Get a collection by ID
 *     tags: [Collections]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Collection ID
 *     responses:
 *       200:
 *         description: Collection details
 *       404:
 *         description: Not found
 */
router.get("/:id", CollectionController.getById);

/**
 * @swagger
 * /inventory/collections/{id}:
 *   put:
 *     summary: Update a collection
 *     tags: [Collections]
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
 *               type:
 *                 type: string
 *                 enum: [LISTED, UNLISTED]
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Updated collection
 *       404:
 *         description: Not found
 */
router.put("/:id", CollectionController.update);

/**
 * @swagger
 * /inventory/collections/{id}:
 *   delete:
 *     summary: Delete a collection
 *     tags: [Collections]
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
router.delete("/:id", CollectionController.delete);

export default router;
