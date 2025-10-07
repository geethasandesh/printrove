import { Request, Response } from "express";
import { StoreCreditsService } from "../services/storecredits.service";

export class StoreCreditsController {
  private storeCreditsService = new StoreCreditsService();

  createStoreCredit = async (req: Request, res: Response): Promise<void> => {
    try {
      const storeCredit = await this.storeCreditsService.createStoreCredit(req.body);
      res.status(201).json({ data: storeCredit });
    } catch (error) {
      res.status(500).json({ message: "Failed to create store credit", error });
    }
  };

  getAllStoreCredits = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const result = await this.storeCreditsService.getAllStoreCredits(page, limit);
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch store credits", error });
    }
  };
}