import { Router } from "express";
import { PrintingController } from "../controllers/printing.controller";

const router = Router();
const printingController = new PrintingController();
// Apply authentication middleware to all routes
// router.use(authenticateJWT);

// Get all printing records
router.get("/", printingController.getPrintingRecords);

// Mark a planning record as completed
router.put("/:planId/complete", printingController.completePrinting);

export default router;
