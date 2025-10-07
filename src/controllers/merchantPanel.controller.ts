import { Request, Response } from "express";
import { MerchantService } from "../services/merchantPanel.service";
import { AuthRequest } from "../middleware/auth.middleware";

export class MerchantPanelController {
  static async create(req: Request, res: Response) {
    try {
      const merchant = await MerchantService.create(req.body);
      res.status(201).json({ success: true, data: merchant });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }

  static async getAll(req: Request, res: Response) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string | undefined;

      const result = await MerchantService.getAll(page, limit, search);
      res.json({ success: true, ...result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  static async getById(req: Request, res: Response) {
    try {
      const merchant = await MerchantService.getById(req.params.id);
      if (!merchant) {
        res.status(404).json({ success: false, message: "Not found" });
      }
      res.json({ success: true, data: merchant });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }

  static async update(req: Request, res: Response) {
    try {
      const merchant = await MerchantService.update(req.params.id, req.body);
      if (!merchant) {
        res.status(404).json({ success: false, message: "Not found" });
      }
      res.json({ success: true, data: merchant });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }

  static async delete(req: Request, res: Response) {
    try {
      const deleted = await MerchantService.delete(req.params.id);
      if (!deleted) {
        res.status(404).json({ success: false, message: "Not found" });
      }
      res.status(204).send();
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }

static async getBalance(req: AuthRequest, res: Response): Promise<void> {
  const merchant_id = req.user?.merchant_id;

  if (!merchant_id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  try {
    const balance = await MerchantService.getBalanceByMerchantId(merchant_id);
    res.json({ success: true, balance }); // ✅ Send response
    return; // ✅ Explicitly return void
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
    return;
  }
}
}
