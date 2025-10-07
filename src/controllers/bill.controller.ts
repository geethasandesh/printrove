import { Request, Response } from "express";
import { BillService } from "../services/bill.service";
import { asyncHandler } from "../middleware/async.handler";
import { logger } from "../winston";
import { PurchaseReceiveService } from "../services/purchase-receive.service.new";

export class BillController {
  private billService: BillService;
  private purchaseReceiveService: PurchaseReceiveService;

  constructor() {
    this.billService = new BillService();
    this.purchaseReceiveService = new PurchaseReceiveService();
  }

  handleWebhook = asyncHandler(async (req: Request, res: Response) => {
    const bill = await this.billService.handleWebhook(req.body);
    res.status(200).json({
      success: true,
      data: bill,
    });
  });

  getBills = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;

    const result = await this.billService.getBillsWithPagination(
      page,
      limit,
      search
    );

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  createBill = asyncHandler(async (req: Request, res: Response) => {
    const bill = await this.billService.createBill(req.body);

    res.status(201).json({
      success: true,
      data: bill,
    });
  });

  getAllBills = asyncHandler(async (req: Request, res: Response) => {
    const bills = await this.billService.getAllBillsWithoutPagination();

    res.status(200).json({
      success: true,
      data: bills,
    });
  });

  getBillById = asyncHandler(async (req: Request, res: Response) => {
    const bill = await this.billService.getBillById(req.params.id);

    res.status(200).json({
      success: true,
      data: bill,
    });
  });

  getByVendorBillNumber = asyncHandler(async (req: Request, res: Response) => {
    const vendorBillNumber = req.params.vendorBillNumber;
    const vendorId = req.query.vendorId as string;
    logger.info(
      `Fetching purchase receives by vendor bill number: ${vendorBillNumber}, vendorId: ${vendorId}`
    );

    if (!vendorBillNumber) {
      return res.status(400).json({
        success: false,
        message: "Vendor bill number is required",
      });
    }

    // Call service method with both parameters
    const purchaseReceives =
      await this.purchaseReceiveService.findByVendorBillNumber(
        vendorBillNumber,
        vendorId // Pass vendorId (might be undefined if not provided)
      );

    return res.status(200).json({
      success: true,
      data: purchaseReceives,
    });
  });
}
