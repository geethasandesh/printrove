import { IProductItem } from "../models/productItem.model";
import ProductItem from "../models/productItem.model";
import { logger } from "../winston";

export class ProductItemService {
  async handleWebhook(data: any): Promise<IProductItem> {
    try {
      // Extract item data, fallback to root if Zoho sends fields at top level
      let itemData = data?.item;
      if (!itemData && data && typeof data === "object" && data.item_id) {
        itemData = data;
      }

      // Validate required fields
      if (!itemData || typeof itemData !== "object") {
        logger.error(
          "Invalid item data format received, payload keys:",
          Object.keys(data || {})
        );
        throw new Error("Invalid item data format received");
      }

      if (!itemData.item_id) {
        logger.error("Missing item ID in data");
        throw new Error("Item ID is required");
      }

      // Save or update the product item
      const productItem = await ProductItem.findOneAndUpdate(
        { item_id: itemData.item_id },
        itemData,
        { upsert: true, new: true }
      );

      const isNew =
        productItem &&
        productItem.createdAt &&
        productItem.updatedAt &&
        productItem.createdAt.getTime() === productItem.updatedAt.getTime();

      logger.info({
        name: productItem.name,
        item_id: productItem.item_id,
        isNew: isNew,
        id: productItem._id,
      });

      return productItem;
    } catch (error) {
      logger.error("Error processing item webhook:", error);
      throw error;
    }
  }

  async getProductItemById(id: string): Promise<IProductItem | null> {
    try {
      return await ProductItem.findById(id).lean();
    } catch (error) {
      console.error("Error fetching product item:", error);
      throw error;
    }
  }

  async getProductItemByItemId(itemId: string): Promise<IProductItem | null> {
    try {
      return await ProductItem.findOne({ item_id: itemId }).lean();
    } catch (error) {
      console.error("Error fetching product item by item_id:", error);
      throw error;
    }
  }

  async getAllProductItems(
    page: number = 1,
    limit: number = 10,
    search?: string
  ): Promise<{
    data: IProductItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    try {
      const query: any = {};
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: "i" } },
          { sku: { $regex: search, $options: "i" } },
        ];
      }

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        ProductItem.find(query).skip(skip).limit(limit).lean(),
        ProductItem.countDocuments(query),
      ]);

      return {
        data: items,
        total,
        page,
        limit,
      };
    } catch (error) {
      console.error("Error fetching product items:", error);
      throw error;
    }
  }

  async getAllProductItemsWithoutPagination(
    search?: string
  ): Promise<IProductItem[]> {
    try {
      logger.info("Fetching all product items without pagination", {
        search: search || "none",
      });

      const query: any = {};
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: "i" } },
          { sku: { $regex: search, $options: "i" } },
        ];
      }

      const items = await ProductItem.find(query).sort({ name: 1 }).lean();

      logger.info(`Retrieved ${items.length} product items without pagination`);
      return items;
    } catch (error) {
      logger.error("Error fetching all product items:", error);
      throw error;
    }
  }

  /**
   * Retrieves ProductItem objects based on a list of product IDs.
   *
   * @param productIds List of product IDs to retrieve
   * @return List of ProductItem objects matching the provided IDs
   */
  async getProductItemsByIds(productIds: string[]): Promise<IProductItem[]> {
    if (!productIds || productIds.length === 0) {
      return [];
    }

    let productItems: IProductItem[] = [];

    try {
      // Option 1: Using a database repository (common approach)
      productItems = await ProductItem.find({
        _id: { $in: productIds },
      }).lean();

      // Option 2: Alternative implementation using stream if repository method isn't available
      /*
      productItems = productIds.stream()
          .map(this::findProductItemById)
          .filter(Objects::nonNull)
          .collect(Collectors.toList());
      */
    } catch (error) {
      logger.error("Error retrieving product items by IDs:", error);
    }

    return productItems;
  }

  /**
   * Helper method for option 2 implementation
   */
  private async findProductItemById(
    productId: string
  ): Promise<IProductItem | null> {
    try {
      return await ProductItem.findById(productId).lean();
    } catch (error) {
      logger.error("Error retrieving product item with ID:", productId, error);
      return null;
    }
  }
}
