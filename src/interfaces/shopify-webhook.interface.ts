export interface ShopifyWebhookEvent {
  topic: string;
  headers: { [key: string]: string };
  rawBody: any;
  receivedAt: Date;
}
