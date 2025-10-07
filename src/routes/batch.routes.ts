import { Router } from "express";
import { BatchController } from "../controllers/batch.controller";

const router = Router();
const controller = new BatchController();

//router.use(authMiddleware); // Protect all batch routes

router.post("/", controller.createBatch);
router.get("/", controller.getBatches);
router.get("/:id", controller.getBatchById);
router.patch("/:id/status", controller.updateBatchStatus);
router.delete("/:id", controller.deleteBatch);
// Mark batch as eligible for picking
router.put("/:id/mark-eligible", controller.markBatchEligibleForPicking);
// New route for downloading batch barcodes
router.get("/:id/barcodes", controller.downloadBatchBarcodes);

export default router;
