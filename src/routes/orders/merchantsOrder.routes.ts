import { Router } from "express";
import { MerchantOrdersController } from "../../controllers/orders/merchantOrders.controller";

const router = Router();
const controller = new MerchantOrdersController();

router.get("/:merchantId/orders", controller.getMerchantOrders);
router.get("/:merchantId/orders/:orderId", controller.getOrderByMerchantAndOrderId);

export default router;
