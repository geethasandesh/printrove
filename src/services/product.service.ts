import Product, { IProductDocument } from "../models/product.model";
import { ICompleteProduct } from "../interfaces/product.interface";
import { s3Service } from "./s3.service";
import { getNextSequence } from "../utils/sequence.helper";
import { logger } from "../winston";
import { ZohoSyncService } from "./zoho-sync.service"; // Import ZohoSyncService

interface VariantListItem {
  productId: string;
  productNumber: string;
  variantNumber: string;
  sku: string;
  variantCombo: string;
  title: string;
  description: string;
  onHand: number;
  committed: number;
  available: number;
  price?: string;
  compareAtPrice?: string;
  costPerItem?: string;
  thumbnailUrl?: string;
  // Add Zoho sync fields
  isZohoSynced: boolean;
  zohoItemId?: string;
  zohoSyncedAt?: Date;
}

interface CollectionProductItem {
  _id: string;
  title: string;
  status: string;
  thumbnailImage?: string;
}

interface ProductImages {
  thumbnails?: Array<{ key: string; url: string }>;
  mockImages?: Array<{ key: string; url: string }>;
}

interface ProductListItem {
  _id: string;
  title: string;
  status: string;
  thumbnailImage?: string;
  zohoSyncStatus: {
    fullySync: boolean;
    totalVariants: number;
    syncedVariants: number;
  };
}

export class ProductService {
  private zohoSyncService: ZohoSyncService;

  constructor() {
    this.zohoSyncService = new ZohoSyncService();
  }

  async createProduct(
    productData: ICompleteProduct
  ): Promise<IProductDocument> {
    try {
      const { product, variantConfigurations } = productData;

      // Generate product sequence number
      const productNumber = await getNextSequence("product", "P");

      // Handle image moves
      if (product.thumbnails?.length > 0) {
        const movedThumbnails = await Promise.all(
          product.thumbnails.map((img) => {
            const moved = s3Service.moveFileFromTemp(img.url);
            // Remove _id if it's not a valid ObjectId
            if (
              img._id &&
              typeof img._id === "string" &&
              !img._id.match(/^[0-9a-fA-F]{24}$/)
            ) {
              delete img._id;
            }
            return moved;
          })
        );
        product.thumbnails = movedThumbnails;
      }

      if (product.mockImages?.length > 0) {
        const movedMockups = await Promise.all(
          product.mockImages.map((img) => {
            const moved = s3Service.moveFileFromTemp(img.url);
            if (
              img._id &&
              typeof img._id === "string" &&
              !img._id.match(/^[0-9a-fA-F]{24}$/)
            ) {
              delete img._id;
            }
            return moved;
          })
        );
        product.mockImages = movedMockups;
      }

      // Generate variant sequences and SKUs
      // Convert variantConfigurations to plain object and filter out Mongoose internal keys
      const plainVariantConfigurations = JSON.parse(
        JSON.stringify(variantConfigurations)
      );
      const validVariantConfigurations = Object.entries(
        plainVariantConfigurations
      )
        .filter(([combo, _]) => {
          // Filter out any keys that start with $ or are mongoose internal properties
          return (
            !combo.startsWith("$__") &&
            !combo.startsWith("$") &&
            combo !== "isNew" &&
            combo !== "_doc" &&
            combo !== "__v"
          );
        })
        .reduce((acc, [combo, config]) => {
          acc[combo] = config;
          return acc;
        }, {} as Record<string, any>);

      logger.info("Valid variant configurations:", {
        originalKeys: Object.keys(variantConfigurations),
        filteredKeys: Object.keys(validVariantConfigurations),
      });

      // Use validVariantConfigurations instead of variantConfigurations
      const processedVariantConfigs = new Map();
      for (const [combo, config] of Object.entries(
        validVariantConfigurations
      )) {
        const variantNumber = await getNextSequence("variant", "V");

        // Clean invalid _id from thumbnails
        if (config.thumbnails?.length > 0) {
          config.thumbnails = config.thumbnails.map((img: any) => {
            if (
              img._id &&
              typeof img._id === "string" &&
              !img._id.match(/^[0-9a-fA-F]{24}$/)
            ) {
              const { _id, ...rest } = img;
              return rest;
            }
            return img;
          });
        }

        // Clean invalid _id from mockImages (if needed)
        if (config.mockImages?.length > 0) {
          config.mockImages = config.mockImages.map((img: any) => {
            if (
              img._id &&
              typeof img._id === "string" &&
              !img._id.match(/^[0-9a-fA-F]{24}$/)
            ) {
              const { _id, ...rest } = img;
              return rest;
            }
            return img;
          });
        }

        // Generate SKU
        const variantValues = config.values.map((v: any) => v.value);
        const sku = this.generateSKU(product.title, variantValues);

        processedVariantConfigs.set(combo, {
          ...config,
          variantNumber,
          pricing: {
            price: config.pricing?.price || "0",
            compareAtPrice: config.pricing?.compareAtPrice || "0",
            costPerItem: config.pricing?.costPerItem || "0",
          },
          inventory: {
            ...config.inventory,
            sku,
          },
          // Set isZohoSynced to false by default for new variants
          isZohoSynced: false,
        });
      }

      const newProduct = new Product({
        ...product,
        productNumber,
        variantConfigurations: processedVariantConfigs,
      });

      // Save the product
      const savedProduct = await newProduct.save();

      // Sync the new product variants to Zoho in the background
      // We don't await this call to avoid blocking the product creation process
      this.syncNewProductToZoho(savedProduct._id.toString())
        .then((results) => {
          logger.info(
            `Zoho sync results for product ${savedProduct._id}:`,
            results
          );
        })
        .catch((error) => {
          logger.error(
            `Error syncing product ${savedProduct._id} to Zoho:`,
            error
          );
        });

      return savedProduct;
    } catch (error) {
      console.error("Error creating product:", error);
      throw error;
    }
  }

  /**
   * Sync a newly created product's variants to Zoho
   * @param productId The ID of the product to sync
   * @returns Results of the sync operation
   */
  async syncNewProductToZoho(productId: string) {
    try {
      return await this.zohoSyncService.syncProductVariantsToZoho(productId);
    } catch (error) {
      logger.error(`Failed to sync product ${productId} to Zoho:`, error);
      throw error;
    }
  }

  private generateSKU(productTitle: string, variantValues: string[]): string {
    // Combine variant values with product title
    // Example: ["Blue", "XL"] + "Half Sleeve Men's T-Shirt" = "Blue XL Half Sleeve Men's T-Shirt"
    return [...variantValues, productTitle].join(" ");
  }

  async getProducts(page: number, limit: number, search?: string) {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { title: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
        ];
      }

      const skip = (page - 1) * limit;
      const total = await Product.countDocuments(query);

      const products = await Product.find(query)
        .populate("printTypes")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      const data = await Promise.all(
        products.map(async (product: any) => {
          // Calculate Zoho sync status
          const variantConfigurations = product.variantConfigurations || {};
          const totalVariants = Object.keys(variantConfigurations).length;
          const syncedVariants = Object.values(variantConfigurations).filter(
            (variant: any) => variant.isZohoSynced === true
          ).length;

          return {
            _id: product._id.toString(),
            title: product.title,
            status: product.status,
            thumbnailImage: product.thumbnailImage,
            zohoSyncStatus: {
              fullySync: totalVariants > 0 && syncedVariants === totalVariants,
              totalVariants,
              syncedVariants,
            },
          };
        })
      );

      return {
        data,
        total,
        page,
        limit,
      };
    } catch (error) {
      throw error;
    }
  }

  async getProductById(
    id: string
  ): Promise<(IProductDocument & { zohoSyncStatus?: any }) | null> {
    try {
      const product = (await Product.findById(id)
        .populate("printTypes")
        .lean()) as unknown as IProductDocument;

      if (!product) return null;

      // Generate presigned URLs for product thumbnails
      if (product.thumbnails?.length > 0) {
        const thumbnailsWithUrls = await Promise.all(
          product.thumbnails.map(async (thumbnail) => ({
            ...thumbnail,
            url: (await s3Service.generatePreSignedUrl(thumbnail.key)) ?? "",
          }))
        );
        product.thumbnails = thumbnailsWithUrls;
      }

      // Generate presigned URLs for mockup images
      if (product.mockImages?.length > 0) {
        const mockImagesWithUrls = await Promise.all(
          product.mockImages.map(async (mockImage) => ({
            ...mockImage,
            url: (await s3Service.generatePreSignedUrl(mockImage.key)) ?? "",
          }))
        );
        product.mockImages = mockImagesWithUrls;
      }

      // Process variant configurations
      if (product.variantConfigurations) {
        const variantConfigsObj = product.variantConfigurations as Map<
          string,
          any
        >;
        const updatedConfigs: Record<string, any> = new Map();

        // Calculate Zoho sync status while processing variants
        let totalVariants = 0;
        let syncedVariants = 0;
        const unsyncedVariants: Array<{
          key: string;
          combination: string;
          sku: string;
        }> = [];

        for (const [combo, config] of Object.entries(variantConfigsObj)) {
          const updatedConfig = { ...config };
          totalVariants++;

          // Track sync status for this variant
          if (config.isZohoSynced === true) {
            syncedVariants++;
          } else {
            unsyncedVariants.push({
              key: combo,
              combination: config.combination || combo,
              sku: config.inventory?.sku || "",
            });
          }

          // Generate presigned URLs for variant thumbnails
          if (config.thumbnails?.length > 0) {
            const variantThumbnailsWithUrls = await Promise.all(
              config.thumbnails.map(
                async (thumbnail: { key: string; url?: string }) => ({
                  ...thumbnail,
                  url:
                    (await s3Service.generatePreSignedUrl(thumbnail.key)) ?? "",
                })
              )
            );
            updatedConfig.thumbnails = variantThumbnailsWithUrls;
          }

          // Process print configurations if they exist
          if (config.printConfigurations?.length > 0) {
            updatedConfig.printConfigurations = await Promise.all(
              config.printConfigurations.map(async (printConfig: any) => ({
                ...printConfig,
                locations: await Promise.all(
                  printConfig.locations.map(async (loc: any) => ({
                    ...loc,
                    gridlines: await Promise.all(
                      (loc.gridlines || []).map(async (grid: any) => ({
                        ...grid,
                        url: grid.key
                          ? await s3Service.generatePreSignedUrl(grid.key)
                          : "",
                      }))
                    ),
                  }))
                ),
              }))
            );
          }

          updatedConfigs[combo] = updatedConfig;
        }

        product.variantConfigurations = updatedConfigs as Map<string, any>;

        // Add zohoSyncStatus to the product response
        (product as any).zohoSyncStatus = {
          fullySync: totalVariants > 0 && syncedVariants === totalVariants,
          totalVariants,
          syncedVariants,
          unsyncedVariants,
        };
      }

      return product;
    } catch (error) {
      console.error("Error fetching product by id:", error);
      throw error;
    }
  }

  async getProductVariants(
    page: number,
    limit: number,
    search?: string
  ): Promise<{
    data: VariantListItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    try {
      const query: any = { isDeleted: false };

      if (search) {
        query.$or = [
          { title: { $regex: search, $options: "i" } },
          {
            "variantConfigurations.combination": {
              $regex: search,
              $options: "i",
            },
          },
          { productNumber: { $regex: search, $options: "i" } },
          {
            "variantConfigurations.variantNumber": {
              $regex: search,
              $options: "i",
            },
          },
        ];
      }

      const skip = (page - 1) * limit;

      const variants = await Product.aggregate([
        { $match: query },
        {
          $project: {
            title: 1,
            description: 1,
            productNumber: 1,
            variantConfigs: { $objectToArray: "$variantConfigurations" },
          },
        },
        { $unwind: "$variantConfigs" },
        {
          $project: {
            productId: "$_id",
            productNumber: 1,
            title: 1,
            description: 1,
            variantNumber: "$variantConfigs.v.variantNumber",
            variantCombo: "$variantConfigs.v.combination",
            sku: "$variantConfigs.v.inventory.sku",
            onHand: "$variantConfigs.v.inventory.location.onHand",
            committed: "$variantConfigs.v.inventory.location.committed",
            available: "$variantConfigs.v.inventory.location.available",
            price: "$variantConfigs.v.pricing.price",
            compareAtPrice: "$variantConfigs.v.pricing.compareAtPrice",
            costPerItem: "$variantConfigs.v.pricing.costPerItem",
            thumbnail: { $arrayElemAt: ["$variantConfigs.v.thumbnails", 0] },
            // Add Zoho sync fields
            isZohoSynced: {
              $cond: {
                if: { $eq: ["$variantConfigs.v.isZohoSynced", true] },
                then: true,
                else: false,
              },
            },
            zohoItemId: "$variantConfigs.v.zohoItemId",
            zohoSyncedAt: "$variantConfigs.v.zohoSyncedAt",
          },
        },
        { $skip: skip },
        { $limit: limit },
      ]);

      // Generate presigned URLs for thumbnails
      const variantsWithUrls = await Promise.all(
        variants.map(async (variant) => {
          let thumbnailUrl;
          if (variant.thumbnail?.key) {
            thumbnailUrl = await s3Service.generatePreSignedUrl(
              variant.thumbnail.key
            );
          }

          return {
            ...variant,
            thumbnailUrl,
            thumbnail: undefined, // Remove the original thumbnail object
          };
        })
      );

      const total = await Product.aggregate([
        { $match: query },
        {
          $project: {
            variantConfigs: { $objectToArray: "$variantConfigurations" },
          },
        },
        { $unwind: "$variantConfigs" },
        { $count: "total" },
      ]).then((result) => result[0]?.total || 0);

      return {
        data: variantsWithUrls,
        total,
        page,
        limit,
      };
    } catch (error) {
      console.error("Error fetching product variants:", error);
      throw error;
    }
  }

  async getProductsByCollection(
    collectionId: string,
    page: number = 1,
    limit: number = 10
  ): Promise<{
    data: ProductListItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    try {
      const skip = (page - 1) * limit;

      const query = {
        collections: collectionId,
        isDeleted: false,
      };

      const [products, total] = await Promise.all([
        Product.find(query)
          .select("_id title status thumbnailImage variantConfigurations")
          .skip(skip)
          .limit(limit)
          .lean(),
        Product.countDocuments(query),
      ]);

      const data = products.map((product: any) => {
        // Calculate Zoho sync status
        const variantConfigurations = product.variantConfigurations || {};
        const totalVariants = Object.keys(variantConfigurations).length;
        const syncedVariants = Object.values(variantConfigurations).filter(
          (variant: any) => variant.isZohoSynced === true
        ).length;

        return {
          _id: product._id.toString(),
          title: product.title,
          status: product.status,
          thumbnailImage: product.thumbnailImage,
          zohoSyncStatus: {
            fullySync: totalVariants > 0 && syncedVariants === totalVariants,
            totalVariants,
            syncedVariants,
          },
        };
      });

      return {
        data,
        total,
        page,
        limit,
      };
    } catch (error) {
      throw error;
    }
  }

  async getProductZohoSyncStatus(productId: string): Promise<{
    fullySync: boolean;
    totalVariants: number;
    syncedVariants: number;
    unsyncedVariants: Array<{
      key: string;
      combination: string;
      sku: string;
    }>;
  }> {
    try {
      const product = await Product.findById(productId).lean();

      if (!product) {
        throw new Error(`Product not found with ID: ${productId}`);
      }

      const variantConfigurations = product.variantConfigurations || {};
      const totalVariants = Object.keys(variantConfigurations).length;

      const syncedVariants = [];
      const unsyncedVariants = [];

      for (const [key, variant] of Object.entries(variantConfigurations)) {
        if (variant.isZohoSynced === true) {
          syncedVariants.push(key);
        } else {
          unsyncedVariants.push({
            key,
            combination: variant.combination || key,
            sku: variant.inventory?.sku || "",
          });
        }
      }

      return {
        fullySync: totalVariants > 0 && syncedVariants.length === totalVariants,
        totalVariants,
        syncedVariants: syncedVariants.length,
        unsyncedVariants,
      };
    } catch (error) {
      logger.error(`Error getting product Zoho sync status:`, error);
      throw error;
    }
  }

  /**
   * Sync product variants to Zoho (for manual trigger)
   * @param productId The ID of the product to sync
   */
  async syncProductToZoho(productId: string) {
    try {
      const results = await this.zohoSyncService.syncProductVariantsToZoho(
        productId
      );

      // Get updated sync status
      const syncStatus = await this.getProductZohoSyncStatus(productId);

      return {
        results,
        syncStatus,
      };
    } catch (error) {
      logger.error(
        `Failed to manually sync product ${productId} to Zoho:`,
        error
      );
      throw error;
    }
  }

  async updateProductImages(
    productId: string,
    images: ProductImages
  ): Promise<IProductDocument | null> {
    try {
      const updateData: { [key: string]: any } = {};

      if (images.thumbnails?.length) {
        // Move all thumbnail images from temp to permanent location
        const movedThumbnails = await Promise.all(
          images.thumbnails.map((img) => s3Service.moveFileFromTemp(img.url))
        );
        updateData.thumbnails = movedThumbnails;
      }

      if (images.mockImages?.length) {
        // Move all mockup images from temp to permanent location
        const movedMockups = await Promise.all(
          images.mockImages.map((img) => s3Service.moveFileFromTemp(img.url))
        );
        updateData.mockImages = movedMockups;
      }

      const updatedProduct = await Product.findByIdAndUpdate(
        productId,
        { $set: updateData },
        { new: true }
      );

      return updatedProduct;
    } catch (error) {
      console.error("Error updating product images:", error);
      throw error;
    }
  }

  async updateProduct(
    id: string,
    productData: Partial<IProductDocument>,
    variantConfigurations: Record<string, any>
  ): Promise<IProductDocument | null> {
    try {
      logger.info(`Updating product ${id}`);
      logger.info(`Product data:`, productData);
      
      const product = await Product.findById(id);

      if (!product) {
        logger.error(`Product not found: ${id}`);
        return null;
      }

      // Update basic product information
      Object.assign(product, productData);

      // Update variant configurations with pricing
      if (variantConfigurations) {
        for (const [combo, config] of Object.entries(variantConfigurations)) {
          if (!config.pricing) {
            config.pricing = {
              price: "0",
              compareAtPrice: "0",
              costPerItem: "0",
            };
          }
        }
        product.variantConfigurations = variantConfigurations as Map<
          string,
          any
        >;
      }

      // Save the updated product
      logger.info(`Saving product ${id}`);
      const updatedProduct = await product.save();
      logger.info(`Product ${id} saved successfully`);

      // Return the product with populated fields and processed URLs
      return this.getProductById(id);
    } catch (error) {
      logger.error("Error updating product:", error);
      logger.error("Error details:", {
        message: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  async deleteProducts(productIds: string[]) {
    try {
      const result = await Product.updateMany(
        { _id: { $in: productIds } },
        { $set: { isDeleted: true } }
      );

      return result;
    } catch (error) {
      console.error("Error deleting products:", error);
      throw error;
    }
  }

  //all get all products
  async getAllProducts(): Promise<IProductDocument[]> {
    try {
      // const products = await Product.find({ isDeleted: false }).lean();
      const products = await Product.find().lean();

      return products.map((product) => ({
        ...product,
        _id: product._id.toString(),
      })) as unknown as IProductDocument[];
    } catch (error) {
      console.error("Error fetching all products:", error);
      throw error;
    }
  }
}
