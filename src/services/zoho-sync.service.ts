import { logger } from "../winston";
import Product from "../models/product.model";
import mongoose from "mongoose";
import { ZohoClient } from "../utils/zoho-client";
import { zohoConfig } from "../config/zoho.config";

interface ZohoItemPayload {
  name: string;
  rate: number;
  purchase_rate?: number; // Add purchase_rate field to interface
  sku?: string;
  description?: string;
  is_taxable?: boolean;
  tax_id?: string;
  item_type?: string;
  unit?: string;
  product_type?: string;
  status?: string;
}

interface ZohoItemResponse {
  code: number;
  message: string;
  item: {
    item_id: string;
    name: string;
    [key: string]: any;
  };
}

interface SyncResult {
  success: boolean;
  variantKey?: string;
  zohoItemId?: string;
  error?: string;
}

export class ZohoSyncService {
  /**
   * Sync a specific product variant to Zoho
   */
  private async syncVariantToZoho(
    productId: string,
    variantKey: string,
    variantData: any
  ): Promise<SyncResult> {
    try {
      // Skip if already synced
      if (variantData.isZohoSynced === true) {
        logger.info(
          `Variant ${variantKey} is already synced with Zoho. Skipping.`
        );
        return {
          success: true,
          variantKey,
          zohoItemId: variantData.zohoItemId,
        };
      }

      const product = await Product.findById(productId);
      if (!product) {
        throw new Error(`Product not found with ID: ${productId}`);
      }

      // Prepare Zoho item payload
      const itemName = `${product.title} - ${
        variantData.combination || variantKey
      }`;
      const price = parseFloat(variantData.pricing?.price || "0");

      const zohoPayload: ZohoItemPayload = {
        name: itemName,
        rate: price,
        purchase_rate: price, // Adding purchase_rate equal to rate for now
        sku: variantData.inventory?.sku || "",
        description: `${product.description || ""} - ${
          variantData.combination || variantKey
        }`,
        is_taxable: false,
        item_type: "sales_and_purchases", // Set item_type to sales_and_purchases
        status: "active",
        product_type: "goods",
        unit: "pcs",
      };

      logger.info(
        `Preparing to sync variant "${variantKey}" to Zoho:`,
        zohoPayload
      );

      // Get Zoho client instance
      const restClient = ZohoClient.getInstance().getClient();

      // Make API call to Zoho Books
      const response = await restClient.post(
        `${zohoConfig.booksUrl}/items?organization_id=${zohoConfig.organizationId}`,
        zohoPayload
      );

      // Handle Zoho response according to documented structure
      const zohoResponse = response.data as ZohoItemResponse;

      if (
        zohoResponse.code === 0 &&
        zohoResponse.item &&
        zohoResponse.item.item_id
      ) {
        logger.info(
          `Successfully synced variant "${variantKey}" to Zoho with ID: ${zohoResponse.item.item_id}`
        );

        // Update the variant in the product document
        const updatePath = `variantConfigurations.${variantKey}`;
        const updateData = {
          [`${updatePath}.isZohoSynced`]: true,
          [`${updatePath}.zohoItemId`]: zohoResponse.item.item_id,
          [`${updatePath}.zohoSyncedAt`]: new Date(),
        };

        await Product.findByIdAndUpdate(
          productId,
          { $set: updateData },
          { new: true }
        );

        return {
          success: true,
          variantKey,
          zohoItemId: zohoResponse.item.item_id,
        };
      } else {
        throw new Error(
          `Failed to sync item. Zoho response: ${JSON.stringify(zohoResponse)}`
        );
      }
    } catch (error: any) {
      logger.error(`Error syncing variant "${variantKey}" to Zoho:`, {
        error: error.response?.data || error.message,
        variantKey,
        productId,
      });

      return {
        success: false,
        variantKey,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Sync all product variants to Zoho
   * @param productId MongoDB ID of the product
   * @returns Array of sync results for each variant
   */
  async syncProductVariantsToZoho(productId: string): Promise<SyncResult[]> {
    try {
      // Validate product ID
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        throw new Error(`Invalid product ID format: ${productId}`);
      }

      // Fetch the product document
      const product = await Product.findById(productId);
      if (!product) {
        throw new Error(`Product not found with ID: ${productId}`);
      }

      logger.info(
        `Starting variant sync for product: ${product.title} (${productId})`
      );

      if (
        !product.variantConfigurations ||
        typeof product.variantConfigurations !== "object"
      ) {
        logger.warn(
          `No variant configurations found for product: ${productId}`
        );
        return [];
      }

      const results: SyncResult[] = [];

      // Use Product model's static method to clean variant configurations
      const cleanVariantConfigs = (Product as any).cleanVariantConfigurations(
        product.variantConfigurations
      );

      logger.info(
        `Found ${
          Object.keys(cleanVariantConfigs).length
        } valid variants to sync:`,
        Object.keys(cleanVariantConfigs)
      );

      // Iterate through variants one by one (sequential processing)
      for (const [variantKey, variantData] of Object.entries(
        cleanVariantConfigs
      )) {
        const variant = variantData as any; // Type assertion for variant data

        // Skip if already synced
        if (variant.isZohoSynced === true) {
          logger.info(
            `Variant ${variantKey} already synced to Zoho. Skipping.`
          );
          results.push({
            success: true,
            variantKey,
            zohoItemId: variant.zohoItemId,
          });
          continue;
        }

        const result = await this.syncVariantToZoho(
          productId,
          variantKey,
          variant
        );
        results.push(result);
      }

      return results;
    } catch (error: any) {
      logger.error(`Error in syncProductVariantsToZoho:`, error);
      throw error;
    }
  }

  /**
   * Sync a specific variant of a product to Zoho (for manual retries)
   * @param productId MongoDB ID of the product
   * @param variantKey Key of the variant in variantConfigurations
   * @returns Sync result for the variant
   */
  async syncSpecificVariantToZoho(
    productId: string,
    variantKey: string
  ): Promise<SyncResult> {
    try {
      // Validate product ID
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        throw new Error(`Invalid product ID format: ${productId}`);
      }

      // Fetch the product document
      const product = await Product.findById(productId);
      if (!product) {
        throw new Error(`Product not found with ID: ${productId}`);
      }

      if (
        !product.variantConfigurations ||
        !product.variantConfigurations.get(variantKey)
      ) {
        throw new Error(
          `Variant "${variantKey}" not found for product: ${productId}`
        );
      }

      // Force sync this specific variant regardless of previous sync status
      const variantData = product.variantConfigurations.get(variantKey);

      // Temporarily set isZohoSynced to false to force a resync
      const currentSyncStatus = variantData.isZohoSynced;
      variantData.isZohoSynced = false;

      const result = await this.syncVariantToZoho(
        productId,
        variantKey,
        variantData
      );

      // If sync failed, restore original sync status
      if (!result.success && currentSyncStatus) {
        const updatePath = `variantConfigurations.${variantKey}.isZohoSynced`;
        await Product.findByIdAndUpdate(
          productId,
          { $set: { [updatePath]: currentSyncStatus } },
          { new: true }
        );
      }

      return result;
    } catch (error: any) {
      logger.error(`Error in syncSpecificVariantToZoho:`, error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Get all product variants that are not synced to Zoho
   * @returns List of products and their unsynced variants
   */
  async getUnsyncedVariants(
    page: number = 1,
    limit: number = 10
  ): Promise<{
    data: Array<{
      productId: string;
      productTitle: string;
      variant: string;
      sku: string;
      price: string;
    }>;
    total: number;
    page: number;
    limit: number;
  }> {
    try {
      const skip = (page - 1) * limit;

      const pipeline = [
        // Filter to get only products with unsynced variants
        {
          $match: {
            variantConfigurations: { $exists: true },
            isDeleted: false,
          },
        },
        // Unwind to separate variants
        {
          $project: {
            title: 1,
            variantItems: { $objectToArray: "$variantConfigurations" },
          },
        },
        { $unwind: "$variantItems" },
        // Filter to get only unsynced variants
        {
          $match: {
            $or: [
              { "variantItems.v.isZohoSynced": { $ne: true } },
              { "variantItems.v.isZohoSynced": { $exists: false } },
            ],
          },
        },
        // Project to get required fields
        {
          $project: {
            _id: 0,
            productId: "$_id",
            productTitle: "$title",
            variant: "$variantItems.k",
            combination: "$variantItems.v.combination",
            sku: "$variantItems.v.inventory.sku",
            price: "$variantItems.v.pricing.price",
          },
        },
      ];

      const countPipeline = [...pipeline, { $count: "total" }];

      const [variants, countResult] = await Promise.all([
        Product.aggregate([...pipeline, { $skip: skip }, { $limit: limit }]),
        Product.aggregate(countPipeline),
      ]);

      const total = countResult[0]?.total || 0;

      return {
        data: variants,
        total,
        page,
        limit,
      };
    } catch (error: any) {
      logger.error(`Error getting unsynced variants:`, error);
      throw error;
    }
  }
}
