import { Router } from "express";
import { CustomBrandingController } from "../controllers/customBranding.controller";
import { authenticate } from "../middleware/auth.middleware";

const router = Router();
const controller = new CustomBrandingController();

router.get("/templates", controller.getTemplates);
router.post("/templates", authenticate, controller.uploadTemplate);
// router.get("/cart", controller.getCart);
// router.post("/checkout", controller.checkout);
router.get("/orders", controller.getOrders);
router.get("/production", controller.getProduction);
router.get("/assignments/:sku", controller.getAssignments);
router.patch("/assignments/:sku", controller.updateAssignments);
router.get("/templates/:id", controller.getOrderById);

export default router;
