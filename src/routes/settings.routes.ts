import { Router } from "express";
import { SettingsController } from "../controllers/settings.controller";

const router = Router();
const controller = new SettingsController();

router.patch("/", controller.patchMerchantSettings);

export default router;
