import { Request, Response } from "express";
import { replenishmentService } from "../services/replenishment.service";

export class ReplenishmentController {
  getRows = async (req: Request, res: Response) => {
    try {
      const { days, search, page, limit, skus, timezone } = req.body || {};
      const result = await replenishmentService.getRows({
        days: Number(days) || 30,
        search: search || "",
        page: Number(page) || 1,
        limit: Number(limit) || 50,
        skus: Array.isArray(skus) ? skus : null,
        timezone: timezone || "Asia/Kolkata",
      });
      res.status(200).json(result);
    } catch (error: any) {
      res.status(500).json({ message: error?.message || "Failed to compute replenishment rows" });
    }
  };
}

export default ReplenishmentController;


