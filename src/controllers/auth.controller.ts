import { Request, RequestHandler, Response } from "express";
import { ZohoAuthStrategy } from "../strategies/auth/ZohoAuthStrategy";
import { AuthContext } from "../strategies/AuthContext";
import { logger } from "../winston";

export const authCallback: RequestHandler = async (req, res, next) => {
  try {
    const { code, provider } = req.query;

    if (!code || !provider) {
      res.status(400).json({ error: "Missing code or provider" });
      return;
    }

    try {
      let strategy;
      logger.info("Provider: ", provider);
      switch (provider) {
        case "zoho":
          strategy = new ZohoAuthStrategy();
          break;
        // future: case 'shopify': strategy = new ShopifyAuthStrategy(); break;
        default:
          res.status(400).json({ error: "Unsupported provider" });
          return;
      }

      const context = new AuthContext(strategy);
      const tokens = await context.exchangeCode(code as string);
      res.status(200).json(tokens);
      return;
    } catch (err: any) {
      res.status(500).json({ error: err.message });
      return;
    }
  } catch (error) {
    next(error);
  }
};
