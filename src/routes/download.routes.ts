import express from "express";
import { downloadController } from "../controllers/download.controller";

const router = express.Router();

// POST route to download branding images as a zip file
router.post("/branding-images", downloadController.downloadBrandingImages);

export default router;
