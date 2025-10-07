import { Request, Response } from "express";
import { CollectionService } from "../services/collection.service";
import { logger } from "../winston";

export class CollectionController {
  /**
   * Create a new collection
   * @route POST /collections
   */
  static async create(req: Request, res: Response): Promise<void> {
    try {
      const collection = await CollectionService.create(req.body);
      res.status(201).json({
        success: true,
        data: collection,
      });
    } catch (error: any) {
      logger.error(`Error creating collection: ${error.message}`, { error });
      res.status(400).json({
        success: false,
        message: error.message || "Failed to create collection",
      });
    }
  }

  /**
   * Get all collections with pagination
   * @route GET /collections
   */
  static async getAll(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string;

      let result;
      if (search) {
        result = await CollectionService.search(search, page, limit);
      } else {
        result = await CollectionService.getAll(page, limit);
      }

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error: any) {
      logger.error(`Error retrieving collections: ${error.message}`, { error });
      res.status(500).json({
        success: false,
        message: "Failed to retrieve collections",
      });
    }
  }

  /**
   * Get a collection by ID
   * @route GET /collections/:id
   */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const collection = await CollectionService.getById(req.params.id);

      if (!collection) {
        res.status(404).json({
          success: false,
          message: "Collection not found",
        });
        return;
      }

      res.status(200).json(collection);
    } catch (error: any) {
      logger.error(`Error retrieving collection: ${error.message}`, { error });
      res
        .status(error.message.includes("Invalid collection ID") ? 400 : 500)
        .json({
          success: false,
          message: error.message || "Failed to retrieve collection",
        });
    }
  }

  /**
   * Update a collection
   * @route PUT /collections/:id
   */
  static async update(req: Request, res: Response): Promise<void> {
    try {
      const collection = await CollectionService.update(
        req.params.id,
        req.body
      );

      if (!collection) {
        res.status(404).json({
          success: false,
          message: "Collection not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: collection,
      });
    } catch (error: any) {
      logger.error(`Error updating collection: ${error.message}`, { error });
      res
        .status(
          error.message.includes("Invalid collection ID") ||
            error.message.includes("already exists")
            ? 400
            : 500
        )
        .json({
          success: false,
          message: error.message || "Failed to update collection",
        });
    }
  }

  /**
   * Delete a collection
   * @route DELETE /collections/:id
   */
  static async delete(req: Request, res: Response): Promise<void> {
    try {
      const deleted = await CollectionService.delete(req.params.id);

      if (!deleted) {
        res.status(404).json({
          success: false,
          message: "Collection not found",
        });
        return;
      }

      res.status(204).send();
    } catch (error: any) {
      logger.error(`Error deleting collection: ${error.message}`, { error });
      res
        .status(error.message.includes("Invalid collection ID") ? 400 : 500)
        .json({
          success: false,
          message: error.message || "Failed to delete collection",
        });
    }
  }
}
