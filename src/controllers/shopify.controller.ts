import { Request, Response } from "express";
import { shopifyConfig } from "../config/shopifyConfig";
import { ShopifyAuthService } from "../services/shoppifyAuth.service";
import { ShopifyStoreService } from "../services/shopifyStore.service";
import { isValidHmac } from "../utils/hmacValidator";
import { logger } from "../winston";

export class ShopifyAuthController {
  static installApp(req: Request, res: Response) {
    // Log the entire query object to see what's available
    logger.info("Full query object:", req.query);

    const { shop } = req.query;
    logger.info("Shopify install request received", { shop });

    if (!shop) {
      logger.error("Missing shop parameter in request");
      res.status(400).send("Missing shop parameter");
    }

    const installUrl = `https://${shop}/admin/oauth/authorize?client_id=${shopifyConfig.apiKey}&scope=${shopifyConfig.scopes}&redirect_uri=${shopifyConfig.redirectUri}&state=randomstring`;

    logger.info(`Redirecting to: ${installUrl}`);
    res.redirect(installUrl);
  }

  static async authCallback(req: Request, res: Response) {
    try {
      const { shop, hmac, code } = req.query;

      if (!shop || !hmac || !code) {
        res.status(400).send("Missing required query parameters");
      }

      if (!isValidHmac(req.query, shopifyConfig.apiSecret)) {
        res.status(400).send("HMAC validation failed");
      }

      const tokenData = await ShopifyAuthService.exchangeCodeForToken(
        shop as string,
        code as string
      );

      console.log("Token Data:", tokenData);

      // Save the token data in MongoDB
      await ShopifyStoreService.saveShopifyToken(shop as string, tokenData);

      logger.info(`Access token stored for shop ${shop}`);

      res
        .status(200)
        .send("App successfully installed! You can close this window.");
    } catch (error) {
      logger.error("Auth Callback Error:", error);
      res.status(500).send("Something went wrong");
    }
  }
}
