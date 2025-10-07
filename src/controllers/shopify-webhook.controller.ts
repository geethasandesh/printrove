import { Request, Response } from "express";
import { ShopifyWebhookService } from "../services/shopify-webhook.service";
import { asyncHandler } from "../middleware/async.handler";

export class ShopifyWebhookController {
  private shopifyWebhookService: ShopifyWebhookService;

  constructor() {
    this.shopifyWebhookService = new ShopifyWebhookService();
  }

  handleOrderCreated = asyncHandler(async (req: Request, res: Response) => {
    const topic = (req.headers["x-shopify-topic"] as string) || "orders/create";

    await this.shopifyWebhookService.processShopifyOrder(
      topic,
      req.headers as { [key: string]: string },
      req.body
    );

    res.status(200).json({ success: true, message: "Stored" });
  });
}
