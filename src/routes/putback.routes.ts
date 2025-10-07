import { Router } from "express";
import { PutbackController } from "../controllers/putback.controller";

const router = Router();
const controller = new PutbackController();

// List batches with pending putbacks
router.get("/", controller.getPendingPutbackBatches);

// Get putback details for a specific picking
router.get("/:pickingId", controller.getPutbackDetailsByPickingId);

// Perform putback operation
router.post("/:pickingId", controller.performPutback);

export default router;
