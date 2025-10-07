import { Request, Response } from "express";
import { ProductItemService } from "../services/productItem.service";
import { asyncHandler } from "../middleware/async.handler";
import { logger } from "../winston";

export class ProductItemController {
  private productItemService: ProductItemService;

  constructor() {
    this.productItemService = new ProductItemService();
  }

  handleWebhook = asyncHandler(async (req: Request, res: Response) => {
    logger.info("Received webhook data:");
    const productItem = await this.productItemService.handleWebhook(req.body);
    res.status(200).json({
      success: true,
      data: productItem,
    });
  });

  getProductItemById = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const productItem = await this.productItemService.getProductItemById(id);

      if (!productItem) {
        res.status(404).json({ message: "Product item not found" });
      }

      res.json(productItem);
    } catch (error) {
      console.error("Error in getProductItemById:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  };

  getProductItemByItemId = async (req: Request, res: Response) => {
    try {
      const { itemId } = req.params;
      const productItem = await this.productItemService.getProductItemByItemId(
        itemId
      );

      if (!productItem) {
        res.status(404).json({ message: "Product item not found" });
      }

      res.json(productItem);
    } catch (error) {
      console.error("Error in getProductItemByItemId:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  };

  getAllProductItems = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      const result = await this.productItemService.getAllProductItems(
        page,
        limit,
        search
      );
      res.json(result);
    } catch (error) {
      console.error("Error in getAllProductItems:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  };

  getAllProductItemsWithoutPagination = async (req: Request, res: Response) => {
    try {
      const productItems =
        await this.productItemService.getAllProductItemsWithoutPagination();
      res.json(productItems);
    } catch (error) {
      console.error("Error in getAllProductItemsWithoutPagination:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  };
}
