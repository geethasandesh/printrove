import express from "express";
import { PickingController } from "../controllers/picking.controller";

const router = express.Router();
const controller = new PickingController();

// Create picking for specific batch
router.post("/batch/:batchId", controller.createPickingForBatch);

// Get all pickings with pagination
router.get("/", controller.getPickings);

// Get picking by ID
router.get("/:id", controller.getPickingById);

// Get detailed picking status with product-level information
router.get("/:id/status", controller.getPickingStatus);

// Mark single product as picked
router.post("/:pickingId/pick", controller.markProductAsPicked);

// Mark multiple products as picked
router.post(
  "/:pickingId/pick-multiple",
  controller.markMultipleProductsAsPicked
);

// Complete a picking
router.put("/:id/complete", controller.completePicking);

export default router;
