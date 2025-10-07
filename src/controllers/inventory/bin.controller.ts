import { Request, Response } from "express";
import { BinService } from "../../services/inventory/bin.service";
import { logger } from "../../winston";

export class BinController {
  /**
   * Create a new bin
   * @route POST /inventory/bins
   */
  static async create(req: Request, res: Response): Promise<void> {
    try {
      const bin = await BinService.create(req.body);
      res.status(201).json({
        success: true,
        data: bin,
      });
    } catch (error: any) {
      logger.error(`Error creating bin: ${error.message}`, { error });
      res.status(400).json({
        success: false,
        message: error.message || "Failed to create bin",
      });
    }
  }

  /**
   * Get all bins with pagination
   * @route GET /inventory/bins
   */
  static async getAll(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      let result;
      if (search) {
        result = await BinService.search(search, page, limit);
      } else {
        result = await BinService.getAll(page, limit);
      }

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error: any) {
      logger.error(`Error retrieving bins: ${error.message}`, { error });
      res.status(500).json({
        success: false,
        message: "Failed to retrieve bins",
      });
    }
  }

  /**
   * Get all bins without pagination
   * @route GET /inventory/bins/all
   */
  static async getAllNoPagination(req: Request, res: Response): Promise<void> {
    try {
      const bins = await BinService.getAllNoPagination();

      res.status(200).json({
        success: true,
        data: bins,
      });
    } catch (error: any) {
      logger.error(`Error retrieving all bins: ${error.message}`, { error });
      res.status(500).json({
        success: false,
        message: "Failed to retrieve all bins",
      });
    }
  }

  /**
   * Get a bin by ID
   * @route GET /inventory/bins/:id
   */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const bin = await BinService.getById(req.params.id);

      if (!bin) {
        res.status(404).json({
          success: false,
          message: "Bin not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: bin,
      });
    } catch (error: any) {
      logger.error(`Error retrieving bin: ${error.message}`, { error });
      res.status(error.message.includes("Invalid bin ID") ? 400 : 500).json({
        success: false,
        message: error.message || "Failed to retrieve bin",
      });
    }
  }

  /**
   * Update a bin
   * @route PUT /inventory/bins/:id
   */
  static async update(req: Request, res: Response): Promise<void> {
    try {
      const bin = await BinService.update(req.params.id, req.body);

      if (!bin) {
        res.status(404).json({
          success: false,
          message: "Bin not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: bin,
      });
    } catch (error: any) {
      logger.error(`Error updating bin: ${error.message}`, { error });
      res
        .status(
          error.message.includes("Invalid bin ID") ||
            error.message.includes("already exists")
            ? 400
            : 500
        )
        .json({
          success: false,
          message: error.message || "Failed to update bin",
        });
    }
  }

  /**
   * Delete a bin
   * @route DELETE /inventory/bins/:id
   */
  static async delete(req: Request, res: Response): Promise<void> {
    try {
      const deleted = await BinService.delete(req.params.id);

      if (!deleted) {
        res.status(404).json({
          success: false,
          message: "Bin not found",
        });
        return;
      }

      res.status(204).send();
    } catch (error: any) {
      logger.error(`Error deleting bin: ${error.message}`, { error });
      res.status(error.message.includes("Invalid bin ID") ? 400 : 500).json({
        success: false,
        message: error.message || "Failed to delete bin",
      });
    }
  }

  /**
   * Find bins by product ID
   * @route GET /inventory/bins/product/:productId
   */
  static async findBinsByProductId(req: Request, res: Response): Promise<void> {
    try {
      const { productId } = req.params;

      const bins = await BinService.findBinsByProductId(productId);

      res.status(200).json({
        success: true,
        data: bins,
        total: bins.length,
      });
    } catch (error: any) {
      logger.error(`Error finding bins by product ID: ${error.message}`, {
        error,
      });
      res
        .status(error.message.includes("Invalid product ID") ? 400 : 500)
        .json({
          success: false,
          message: error.message || "Failed to find bins for product",
        });
    }
  }
}
