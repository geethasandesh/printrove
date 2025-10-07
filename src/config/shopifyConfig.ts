import dotenv from "dotenv";
dotenv.config();

export const shopifyConfig = {
  apiKey: process.env.SHOPIFY_API_KEY!,
  apiSecret: process.env.SHOPIFY_API_SECRET!,
  scopes: process.env.SHOPIFY_SCOPES!,
  redirectUri: process.env.SHOPIFY_REDIRECT_URI!,
  apiVersion: process.env.SHOPIFY_API_VERSION || "2024-04",
};
