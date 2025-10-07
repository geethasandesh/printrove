import { Request, Response } from "express";
import { VendorCreditService } from "../services/vendor-credit.service";
import { asyncHandler } from "../middleware/async.handler";

export class VendorCreditController {
  private vendorCreditService: VendorCreditService;

  constructor() {
    this.vendorCreditService = new VendorCreditService();
  }

  handleWebhook = asyncHandler(async (req: Request, res: Response) => {
    const vendorCredit = await this.vendorCreditService.handleWebhook(req.body);
    res.status(200).json({
      success: true,
      data: vendorCredit,
    });
  });

  getAllVendorCredits = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;
    const days = req.query.days ? parseInt(req.query.days as string) : undefined;

    const result =
      await this.vendorCreditService.getVendorCreditsWithPagination(
        page,
        limit,
        search,
        days
      );

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  getVendorCreditsByDateRange = asyncHandler(async (req: Request, res: Response) => {
    const days = parseInt(req.params.days);
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    if (isNaN(days) || days <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Days parameter must be a positive number'
      });
    }

    const result = await this.vendorCreditService.getVendorCreditsByDateRange(
      days,
      page,
      limit
    );

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  getVendorCreditById = asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id;
    const vendorCredit = await this.vendorCreditService.getVendorCreditById(id);
    
    if (!vendorCredit) {
      return res.status(404).json({
        success: false,
        message: 'Vendor credit not found'
      });
    }
    
    res.status(200).json({
      success: true,
      data: vendorCredit
    });
  });

  createVendorCredit = asyncHandler(async (req: Request, res: Response) => {
    const vendorCredit = await this.vendorCreditService.createVendorCredit(req.body);
    
    res.status(201).json({
      success: true,
      data: vendorCredit
    });
  });

  saveDraftVendorCredit = asyncHandler(async (req: Request, res: Response) => {
    const draftVendorCredit = await this.vendorCreditService.saveDraftVendorCredit(req.body);
    
    res.status(201).json({
      success: true,
      data: draftVendorCredit,
      message: 'Draft vendor credit saved successfully'
    });
  });

  updateVendorCreditStatus = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { status } = req.body;
    
    if (!status || !['draft', 'active'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be either "draft" or "active"'
      });
    }
    
    const vendorCredit = await this.vendorCreditService.updateVendorCreditStatus(id, status);
    
    res.status(200).json({
      success: true,
      data: vendorCredit,
      message: `Vendor credit status updated to ${status}`
    });
  });

  completeDraftVendorCredit = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const updateData = req.body;
    
    if (!updateData.reference_number && !updateData.purchase_bill_reference && !updateData.date && !updateData.line_items) {
      return res.status(400).json({
        success: false,
        message: 'At least one field must be provided to complete the draft'
      });
    }
    
    const vendorCredit = await this.vendorCreditService.completeDraftVendorCredit(id, updateData);
    
    res.status(200).json({
      success: true,
      data: vendorCredit,
      message: 'Draft vendor credit completed successfully'
    });
  });

  updateVendorCredit = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const updateData = req.body;

    const vendorCredit = await this.vendorCreditService.updateVendorCredit(id, updateData);

    res.status(200).json({
      success: true,
      data: vendorCredit,
      message: 'Vendor credit updated successfully'
    });
  });

  deleteVendorCredit = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    await this.vendorCreditService.deleteVendorCredit(id);

    res.status(200).json({
      success: true,
      message: 'Vendor credit deleted successfully'
    });
  });
}
