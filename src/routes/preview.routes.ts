import { Router } from "express";
import { PreviewController } from "../controllers/preview.controller";

const router = Router();
const previewController = new PreviewController();

/**
 * @route GET /
 * @desc Get all planning records with "Printing" status
 * @access Private
 */
router.get("/", (req, res) => previewController.getPrintingRecords(req, res));

/**
 * @route GET /:planningId
 * @desc Get detailed preview information for a specific planning record
 * @access Private
 */
router.get("/:planningId", (req, res) =>
  previewController.getPreviewDetails(req, res)
);

router.put("/:planningId/status", (req, res) =>
  previewController.updatePreviewStatus(req, res)
);

export default router;
