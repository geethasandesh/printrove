import { NextFunction, Request, Response } from "express";
import { PrintConfigService } from "../../services/inventory/printconfig.service";

export class PrintConfigController {
  static async getAll(req: Request, res: Response) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const result = await PrintConfigService.getAll(page, limit);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        message: err instanceof Error ? err.message : "Failed to fetch data",
      });
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const config = await PrintConfigService.getById(req.params.id);
      if (!config) res.status(404).json({ message: "PrintConfig not found" });
      res.json(config);
    } catch (error) {
      res.status(400).json({
        message: error instanceof Error ? error.message : "Invalid request",
      });
      next(error);
    }
  }

  static async create(req: Request, res: Response) {
    try {
      const config = await PrintConfigService.create(req.body);
      res.status(201).json(config);
    } catch (err) {
      res.status(400).json({
        message:
          err instanceof Error ? err.message : "Failed to create PrintConfig",
      });
    }
  }

  static async update(req: Request, res: Response) {
    try {
      const config = await PrintConfigService.update(req.params.id, req.body);
      if (!config) res.status(404).json({ message: "PrintConfig not found" });
      res.json(config);
    } catch (err) {
      res.status(400).json({
        message:
          err instanceof Error ? err.message : "Failed to update PrintConfig",
      });
    }
  }

  static async delete(req: Request, res: Response) {
    try {
      const result = await PrintConfigService.delete(req.params.id);
      if (!result) res.status(404).json({ message: "PrintConfig not found" });
      res.status(204).send();
    } catch (err) {
      res.status(400).json({
        message:
          err instanceof Error ? err.message : "Failed to delete PrintConfig",
      });
    }
  }
}
