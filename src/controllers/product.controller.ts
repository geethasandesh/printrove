import { Request, Response } from "express";
import { ProductService } from "../services/product.service";
import { logger } from "../winston";

export class ProductController {
  private productService: ProductService;

  constructor() {
    this.productService = new ProductService();
  }

  createProduct = async (req: Request, res: Response) => {
    try {
      const product = await this.productService.createProduct(req.body);
      res.status(201).json({
        success: true,
        data: product,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  getProducts = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.productService.getProducts(page, limit, search);

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  getProductById = async (req: Request, res: Response) => {
    try {
      const product = await this.productService.getProductById(req.params.id);

      if (!product) {
        res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      res.status(200).json({
        success: true,
        data: product,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  getProductVariants = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.productService.getProductVariants(
        page,
        limit,
        search
      );

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  updateProductImages = async (req: Request, res: Response) => {
    try {
      const { productId } = req.params;
      const { thumbnails, mockImages } = req.body;

      const updatedProduct = await this.productService.updateProductImages(
        productId,
        {
          thumbnails,
          mockImages,
        }
      );

      if (!updatedProduct) {
        res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      res.status(200).json({
        success: true,
        data: updatedProduct,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  updateProduct = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { product, variantConfigurations } = req.body;

      const updatedProduct = await this.productService.updateProduct(
        id,
        product,
        variantConfigurations
      );

      if (!updatedProduct) {
        res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }

      res.status(200).json({
        success: true,
        data: updatedProduct,
      });
    } catch (error) {
      console.error("Error updating product:", error);
      res.status(500).json({
        success: false,
        message: "Failed to update product",
        error:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  deleteProducts = async (req: Request, res: Response) => {
    try {
      const { productIds } = req.body;

      if (!Array.isArray(productIds) || productIds.length === 0) {
        res.status(400).json({
          success: false,
          message: "Please provide an array of product IDs",
        });
      }

      const result = await this.productService.deleteProducts(productIds);

      res.status(200).json({
        success: true,
        message: `Successfully deleted ${result.modifiedCount} products`,
        data: result,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };
  //all get all products
  getAllProducts = async (req: Request, res: Response) => {
    try {
      const products = await this.productService.getAllProducts();

      res.status(200).json({
        success: true,
        data: products,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "An unknown error occurred",
      });
    }
  };

  /**
   * Get Zoho sync status for a product
   */
  getProductZohoSyncStatus = async (req: Request, res: Response) => {
    try {
      const { productId } = req.params;

      if (!productId) {
        res.status(400).json({
          success: false,
          message: "Product ID is required",
        });
      }

      const syncStatus = await this.productService.getProductZohoSyncStatus(
        productId
      );

      res.status(200).json({
        success: true,
        data: syncStatus,
      });
    } catch (error: any) {
      logger.error("Error getting product Zoho sync status:", error);
      res.status(500).json({
        success: false,
        message: "Failed to get product Zoho sync status",
        error: error.message,
      });
    }
  };

  /**
   * Manually sync product variants to Zoho
   */
  syncProductToZoho = async (req: Request, res: Response) => {
    try {
      const { productId } = req.params;

      if (!productId) {
        res.status(400).json({
          success: false,
          message: "Product ID is required",
        });
      }

      const result = await this.productService.syncProductToZoho(productId);

      res.status(200).json({
        success: true,
        message: "Product variants sync to Zoho completed",
        ...result,
      });
    } catch (error: any) {
      logger.error("Error syncing product to Zoho:", error);
      res.status(500).json({
        success: false,
        message: "Failed to sync product to Zoho",
        error: error.message,
      });
    }
  };
}
