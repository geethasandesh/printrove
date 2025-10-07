import axios from "axios";
import { shopifyConfig } from "../config/shopifyConfig";

export class ShopifyAuthService {
  static async exchangeCodeForToken(shop: string, code: string): Promise<any> {
    const response = await axios.post(
      `https://${shop}/admin/oauth/access_token`,
      {
        client_id: shopifyConfig.apiKey,
        client_secret: shopifyConfig.apiSecret,
        code,
      }
    );

    return response.data;
  }
}
