import { Request, Response } from "express";
import { logger } from "../../winston";
import { ProductGridService } from "../../services/inventory/productGrid.service";

export class ProductGridController {
  /**
   * @route GET /product-grids
   * @desc Get all product grids
   */
  static async getAll(req: Request, res: Response): Promise<void> {
    try {
      const grids = await ProductGridService.getAll();
      res.status(200).json({ success: true, data: grids });
    } catch (error: any) {
      logger.error(`Error retrieving product grids: ${error.message}`, {
        error,
      });
      res
        .status(500)
        .json({ success: false, message: "Failed to retrieve product grids" });
    }
  }

  /**
   * @route GET /product-grids/:id
   * @desc Get product grid by ID
   */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const grid = await ProductGridService.getById(id);

      if (!grid) {
        res
          .status(404)
          .json({ success: false, message: "Product grid not found" });
        return;
      }

      res.status(200).json({ success: true, data: grid });
    } catch (error: any) {
      logger.error(`Error retrieving product grid: ${error.message}`, {
        error,
      });
      res
        .status(500)
        .json({ success: false, message: "Failed to retrieve product grid" });
    }
  }

  /**
   * @route POST /product-grids
   * @desc Create a new product grid
   */
  static async create(req: Request, res: Response): Promise<void> {
    try {
      const grid = await ProductGridService.create(req.body);
      res.status(201).json({ success: true, data: grid });
    } catch (error: any) {
      logger.error(`Error creating product grid: ${error.message}`, { error });
      res.status(400).json({
        success: false,
        message: error.message || "Failed to create product grid",
      });
    }
  }

  /**
   * @route PUT /product-grids/:id
   * @desc Update an existing product grid by ID
   */
  static async update(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updatedGrid = await ProductGridService.updateById(id, req.body);

      if (!updatedGrid) {
        res
          .status(404)
          .json({ success: false, message: "Product grid not found" });
        return;
      }

      res.status(200).json({ success: true, data: updatedGrid });
    } catch (error: any) {
      logger.error(`Error updating product grid: ${error.message}`, { error });
      res.status(400).json({
        success: false,
        message: error.message || "Failed to update product grid",
      });
    }
  }

  /**
   * @route DELETE /product-grids/:id
   * @desc Delete a product grid by ID
   */
  static async delete(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const deleted = await ProductGridService.deleteById(id);

      if (!deleted) {
        res
          .status(404)
          .json({ success: false, message: "Product grid not found" });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Product grid deleted successfully",
      });
    } catch (error: any) {
      logger.error(`Error deleting product grid: ${error.message}`, { error });
      res
        .status(500)
        .json({ success: false, message: "Failed to delete product grid" });
    }
  }
}
