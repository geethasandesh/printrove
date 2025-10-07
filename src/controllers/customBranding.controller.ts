import { Request, Response } from "express";
import { CustomBrandingService } from "../services/customBranding.service";
import { StoreCreditsService } from "../services/storecredits.service";
import { AuthRequest } from "../middleware/auth.middleware";

export class CustomBrandingController {
  private service = new CustomBrandingService();
  private storeCreditsService = new StoreCreditsService();

  getTemplates = async (_req: Request, res: Response): Promise<void> => {
    const templates = await this.service.getTemplates();
    res.status(200).json({ success: true, data: templates });
  };

  uploadTemplate = async (req: AuthRequest, res: Response): Promise<void> => {
    const { name, email, total_order_value, templates } = req.body;

    if (!Array.isArray(templates)) {
      res.status(400).json({ success: false, message: "Expected 'templates' to be an array." });
      return;
    }

    const merchant_id = req.user?.merchant_id;

    if (!merchant_id) {
      res.status(401).json({ success: false, message: "Unauthorized: No merchant ID in token." });
      return;
    }

    try {
      // Check credit balance
      await this.storeCreditsService.validateAndDeductCredit(merchant_id, total_order_value);

      // Clean templates
      const cleanedTemplates = templates.map((template) => {
        if ((template.color || "").toLowerCase() !== "black & white") {
          delete template.white_qty;
          delete template.black_qty;
        }
        return { ...template, status: "Pending" };
      });

      // Create order
      const created = await this.service.createBrandingOrder({
        name,
        email,
        total_order_value,
        templates: cleanedTemplates,
      });

      res.status(201).json({
        success: true,
        message: "Branding order created successfully",
        merchant_id, // ✅ send it back in response
        custom_branding_id: created._id,
        name: created.name,
        email: created.email,
        total_order_value: created.total_order_value,
        templates: created.templates.map((t: any) => {
          const plain = t.toObject?.() || t;
          return {
            ...plain,
            template_id: plain._id,
          };
        }),
      });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  };

  getOrders = async (_req: Request, res: Response): Promise<void> => {
    const orders = await this.service.getOrders();
    res.status(200).json({ success: true, data: orders });
  };

  getOrderById = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    try {
      const order = await this.service.getOrderById(id);
      if (!order) {
        res.status(404).json({ success: false, message: "Order not found" });
        return;
      }
      res.status(200).json({ success: true, data: order });
    } catch (error) {
      res.status(400).json({ success: false, message: "Invalid ID or error fetching order", error });
    }
  };

  getProduction = async (_req: Request, res: Response): Promise<void> => {
    const result = await this.service.getProductionStatus();
    res.status(200).json({ success: true, data: result });
  };

  getAssignments = async (req: Request, res: Response): Promise<void> => {
    const { sku } = req.params;
    const result = await this.service.getAssignments(sku);
    if (!result) {
      res.status(404).json({ success: false, message: "Template not found" });
    } else {
      res.status(200).json({ success: true, data: result });
    }
  };

  updateAssignments = async (req: Request, res: Response): Promise<void> => {
    const { sku } = req.params;
    const { associated_products } = req.body;
    const result = await this.service.updateAssignments(sku, associated_products);
    if (!result || result.modifiedCount === 0) {
      res.status(404).json({ success: false, message: "Template not found or not updated" });
    } else {
      res.status(200).json({
        success: true,
        message: "Products assigned to branding successfully",
        data: result,
      });
    }
  };
}
