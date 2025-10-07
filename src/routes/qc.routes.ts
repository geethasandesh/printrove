import { Router } from "express";
import QCController from "../controllers/qc.controller";

const router = Router();

// Get all QC records
router.get("/", QCController.getQCRecords);

// Get QC details for a specific planning record
router.get("/:planId", QCController.getQCDetails);

// Update QC status (pass/fail)
router.put("/:planId", QCController.updateQCStatus);

export default router;
