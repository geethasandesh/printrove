import { Request, Response } from "express";
import { VendorService } from "../services/vendor.service";
import { asyncHandler } from "../middleware/async.handler";
import { logger } from "../winston";

export class VendorController {
  private vendorService: VendorService;

  constructor() {
    this.vendorService = new VendorService();
  }

  handleWebhook = asyncHandler(async (req: Request, res: Response) => {
    const vendor = await this.vendorService.handleWebhook(req.body);
    res.status(200).json({
      success: true,
      data: vendor,
    });
  });

  getAllVendors = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;

    const result = await this.vendorService.getVendorsWithPagination(
      page,
      limit,
      search
    );

    res.status(200).json({
      success: true,
      ...result,
    });
  });

  getAllVendorsWithoutPagination = asyncHandler(
    async (req: Request, res: Response) => {
      const vendors = await this.vendorService.getAllVendorsWithoutPagination();
      res.status(200).json({
        success: true,
        data: vendors,
      });
    }
  );

  getVendorById = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const vendorDetails = await this.vendorService.getVendorDetailsById(id);
      res.json(vendorDetails);
    } catch (error) {
      logger.error("Error in getVendorById controller:", error);
      res.status(500).json({ error: (error as Error).message });
    }
  };

  fetchVendorsFromZoho = asyncHandler(async (req: Request, res: Response) => {
    try {
      const vendors = await this.vendorService.getVendors();
      res.status(200).json({
        success: true,
        message: "Vendors fetched successfully from Zoho API",
        count: vendors.length,
        data: vendors,
      });
    } catch (error) {
      logger.error("Error in fetchVendorsFromZoho controller:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch vendors from Zoho API",
        error: (error as Error).message,
      });
    }
  });
}
