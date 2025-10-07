import { logger } from "../winston";
import ShopifyWebhookEvent, {
  IShopifyWebhookEvent,
} from "../models/shopifyWebhook.model";

export class ShopifyWebhookService {
  async processShopifyOrder(
    topic: string,
    headers: { [key: string]: string },
    body: any
  ): Promise<IShopifyWebhookEvent> {
    try {
      logger.info("Processing Shopify order webhook", { topic });

      const webhookEvent = await ShopifyWebhookEvent.create({
        topic,
        headers,
        rawBody: body,
        receivedAt: new Date(),
      });

      logger.info("Shopify webhook event stored successfully", {
        id: webhookEvent._id,
      });

      return webhookEvent;
    } catch (error) {
      logger.error("Error processing Shopify order webhook", { error, topic });
      throw error;
    }
  }
}
