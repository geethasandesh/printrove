import { Router } from "express";
import { PutAwayController } from "../controllers/putaway.controller";

const router = Router();
const controller = new PutAwayController();

// Create a new put away record
router.post("/", controller.createPutAway);

// Get all put away records with pagination
router.get("/", controller.getPutAways);

// Get a specific put away record by ID
router.get("/:id", controller.getPutAwayById);

// Delete a put away record
router.delete("/:id", controller.deletePutAway);

export default router;
