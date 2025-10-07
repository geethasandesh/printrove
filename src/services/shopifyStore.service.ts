import ShopifyStore, { IShopifyStore } from "../models/shopify.model";
import { AppError } from "../middleware/error.middleware";
import { logger } from "../winston";

interface ShopifyTokenData {
  access_token: string;
  scope: string;
  [key: string]: any; // For any additional fields from Shopify
}

export class ShopifyStoreService {
  /**
   * Save or update a Shopify store access token
   * @param shop - Shopify store domain
   * @param tokenData - The token data returned from Shopify OAuth
   */
  static async saveShopifyToken(
    shop: string,
    tokenData: ShopifyTokenData
  ): Promise<IShopifyStore> {
    try {
      logger.info(`Saving Shopify store token for shop: ${shop}`);

      // Extract the needed fields from token data
      const { access_token, scope, ...metadata } = tokenData;

      // Check if store already exists
      const existingStore = await ShopifyStore.findOne({ shop });

      if (existingStore) {
        // Update existing store
        logger.info(`Updating existing Shopify store token for shop: ${shop}`);

        existingStore.accessToken = access_token;
        existingStore.scope = scope;
        existingStore.isActive = true;
        existingStore.metadata = metadata;

        await existingStore.save();
        return existingStore;
      } else {
        // Create new store entry
        logger.info(`Creating new Shopify store token for shop: ${shop}`);

        const shopifyStore = await ShopifyStore.create({
          shop,
          accessToken: access_token,
          scope,
          isActive: true,
          metadata,
        });

        return shopifyStore;
      }
    } catch (error) {
      logger.error("Failed to save Shopify store token", { error, shop });
      throw new AppError("Failed to save Shopify integration data", 500);
    }
  }

  /**
   * Get a store by shop domain
   * @param shop - Shopify store domain
   */
  static async getStoreByDomain(shop: string): Promise<IShopifyStore | null> {
    try {
      const store = await ShopifyStore.findOne({ shop, isActive: true });
      return store;
    } catch (error) {
      logger.error("Error fetching Shopify store", { error, shop });
      throw error;
    }
  }

  /**
   * Deactivate a store
   * @param shop - Shopify store domain
   */
  static async deactivateStore(shop: string): Promise<void> {
    try {
      const store = await ShopifyStore.findOne({ shop });

      if (store) {
        store.isActive = false;
        await store.save();
        logger.info(`Shopify store deactivated for shop: ${shop}`);
      }
    } catch (error) {
      logger.error(`Error deactivating Shopify store for shop: ${shop}`, {
        error,
      });
      throw error;
    }
  }
}
