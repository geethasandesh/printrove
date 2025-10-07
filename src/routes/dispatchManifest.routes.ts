import { Router } from "express";
import { DispatchManifestController } from "../controllers/dispatchManifest.controller";

const router = Router();
const controller = new DispatchManifestController();

/**
 * @swagger
 * /dispatch/manifest:
 *   post:
 *     summary: Create a new dispatch manifest
 *     tags: [Dispatch]
 *     description: Create a new dispatch manifest with pickup person details and shipping company
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - pickupPerson
 *               - pickupPersonNumber
 *               - shippingCompany
 *             properties:
 *               pickupPerson:
 *                 type: string
 *                 description: Name of the person picking up the packages
 *               pickupPersonNumber:
 *                 type: string
 *                 description: Contact number of the pickup person
 *               shippingCompany:
 *                 type: string
 *                 description: Name of the shipping company
 *     responses:
 *       201:
 *         description: Dispatch manifest created successfully
 *       400:
 *         description: Bad request - Missing required fields
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.post("/manifest", controller.createDispatchManifest);

/**
 * @swagger
 * /dispatch/manifests:
 *   get:
 *     summary: Get a paginated list of dispatch manifests
 *     tags: [Dispatch]
 *     description: Retrieve a paginated list of dispatch manifests with sorting and search options
 *     security:
 *       - bearerAuth: []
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
 *         description: Optional search term for filtering
 *     responses:
 *       200:
 *         description: A paginated list of dispatch manifests
 *       401:
 *         description: Unauthorized - Authentication required
 *       500:
 *         description: Server error
 */
router.get("/manifests", controller.getDispatchManifests);

/**
 * @swagger
 * /dispatch/manifest/{id}:
 *   get:
 *     summary: Get a dispatch manifest by ID
 *     tags: [Dispatch]
 *     description: Retrieve details of a specific dispatch manifest
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Dispatch Manifest ID
 *     responses:
 *       200:
 *         description: Dispatch manifest retrieved successfully
 *       401:
 *         description: Unauthorized - Authentication required
 *       404:
 *         description: Dispatch manifest not found
 *       500:
 *         description: Server error
 */
router.get("/manifest/:id", controller.getDispatchManifestById);

/**
 * @swagger
 * /dispatch/orders:
 *   put:
 *     summary: Update orders associated with a dispatch manifest
 *     tags: [Dispatch]
 *     description: Update the list of order IDs associated with a dispatch manifest
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - manifestId
 *               - orderIds
 *             properties:
 *               manifestId:
 *                 type: string
 *                 description: ID of the dispatch manifest to update
 *               orderIds:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array of order IDs to associate with the manifest
 *     responses:
 *       200:
 *         description: Dispatch manifest orders updated successfully
 *       400:
 *         description: Bad request - Missing required fields
 *       401:
 *         description: Unauthorized - Authentication required
 *       404:
 *         description: Manifest not found
 *       500:
 *         description: Server error
 */
router.put("/orders", controller.updateDispatchOrders);

/**
 * @swagger
 * /dispatch/manifest/status:
 *   put:
 *     summary: Update the status of a dispatch manifest
 *     tags: [Dispatch]
 *     description: Update the status of a dispatch manifest (PENDING, PROCESSING, COMPLETED, CANCELLED)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - manifestId
 *               - status
 *             properties:
 *               manifestId:
 *                 type: string
 *                 description: ID of the dispatch manifest
 *               status:
 *                 type: string
 *                 enum: [PENDING, PROCESSING, COMPLETED, CANCELLED]
 *                 description: New status value
 *     responses:
 *       200:
 *         description: Dispatch manifest status updated successfully
 *       400:
 *         description: Bad request - Missing required fields or invalid status
 *       401:
 *         description: Unauthorized - Authentication required
 *       404:
 *         description: Manifest not found
 *       500:
 *         description: Server error
 */
router.put("/manifest/status", controller.updateManifestStatus);

export default router;
