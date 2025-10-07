import { Router } from "express";
import { ShopifyWebhookController } from "../../controllers/shopify-webhook.controller";

const router = Router();
const webhookController = new ShopifyWebhookController();

router.post("/order/create", webhookController.handleOrderCreated);

export default router;
