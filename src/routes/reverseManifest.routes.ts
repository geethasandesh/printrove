import express from "express";
import { ReverseManifestController } from "../controllers/reverseManifest.controller";

const router = express.Router();
const reverseManifestController = new ReverseManifestController();

// Create a new reverse manifest
router.post("/", reverseManifestController.createManifest);

// Get all reverse manifests with pagination
router.get("/", reverseManifestController.getManifests);

// Get a reverse manifest by ID
router.get("/:id", reverseManifestController.getManifestById);

// Scan an order for a manifest (without adding it)
router.put("/:manifestId/scan", reverseManifestController.scanOrder);

// Add an order to a manifest
router.post("/:manifestId/order", reverseManifestController.addOrder);

// Remove an order from a manifest
router.delete(
  "/:manifestId/order/:orderId",
  reverseManifestController.removeOrder
);

// Update products for an order in a manifest
router.post(
  "/:manifestId/order/:orderId/products",
  reverseManifestController.updateOrderProducts
);

// Reset order processed status
router.post(
  "/:manifestId/order/:orderId/reset",
  reverseManifestController.resetOrderProcessedStatus
);

// Complete a manifest
router.post(
  "/:manifestId/complete",
  reverseManifestController.completeManifest
);

// Delete a manifest
router.delete("/:id", reverseManifestController.deleteManifest);

export default router;
