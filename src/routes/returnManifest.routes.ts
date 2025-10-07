import express from "express";
import { ManifestController } from "../controllers/returnManifest.controller";

const router = express.Router();
const manifestController = new ManifestController();

// Create a new return manifest
router.post("/", manifestController.createManifest);

// Get all return manifests with pagination
router.get("/paginated", manifestController.getManifests);

// Get return manifest by ID
router.get("/:id", manifestController.getManifestById);

// Scan an order and add it to a return manifest
router.put("/:manifestId/scan-order", manifestController.scanOrderForManifest);

// Scan an order without adding it to manifest
router.put("/:manifestId/scan", manifestController.scanOrder);

// Add an order to the manifest
router.post("/:manifestId/order", manifestController.addOrder);

// Remove an order from the manifest
router.delete("/:manifestId/order/:orderId", manifestController.removeOrder);

// Reset an order's processed status
router.put(
  "/:manifestId/order/:orderId/reset",
  manifestController.resetOrderProcessedStatus
);

// Update product inventory types for an order in a return manifest
router.put(
  "/:manifestId/order/:orderId/products",
  manifestController.updateOrderProducts
);

// Complete a return manifest
router.put("/:manifestId/complete", manifestController.completeManifest);

// Delete a return manifest (soft delete)
router.delete("/:id", manifestController.deleteManifest);

export default router;
