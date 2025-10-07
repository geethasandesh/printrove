import { Router } from "express";
import { StoreCreditsController } from "../controllers/storecredits.controller";

const router = Router();
const storeCreditController = new StoreCreditsController();

router.post("/", storeCreditController.createStoreCredit);
router.get("/", storeCreditController.getAllStoreCredits);
export default router;
