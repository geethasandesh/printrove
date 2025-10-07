import { Request, Response } from "express";
import { asyncHandler } from "../middleware/async.handler";
import { PurchaseReceiveService } from "../services/purchase-receive.service.new";

export class PurchaseReceiveController {
  private purchaseReceiveService: PurchaseReceiveService;

  constructor() {
    this.purchaseReceiveService = new PurchaseReceiveService();
  }

  createPurchaseReceive = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.purchaseReceiveService.createPurchaseReceive(
      req.body
    );

    res.status(201).json({
      success: true,
      data: result,
    });
  });

  getAllPurchaseReceives = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;

    const result =
      await this.purchaseReceiveService.getPurchaseReceivesWithPagination(
        page,
        limit,
        search
      );

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  getPurchaseReceiveById = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.purchaseReceiveService.getPurchaseReceiveById(
      req.params.id
    );

    if (!result) {
      res.status(404).json({
        success: false,
        error: "Purchase receive not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  });
}
