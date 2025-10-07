import BrandingTemplate from "../models/customBranding.model";
import mongoose from "mongoose";

export class CustomBrandingService {
  async getTemplates() {
    return await BrandingTemplate.find();
  }

  async createBrandingOrder(data: {
    name: string;
    email: string;
    total_order_value: number;
    templates: any[];
  }) {
    const brandingOrder = new BrandingTemplate(data);
    return await brandingOrder.save();
  }

  async getOrders() {
    return await BrandingTemplate.find({}, "name email total_order_value createdAt");
  }

  async getOrderById(id: string) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid Order ID");
    }

    return await BrandingTemplate.findById(id);
  }

  async getProductionStatus() {
    const orders = await BrandingTemplate.find().lean();

    return orders.flatMap(order =>
      order.templates.map(template => ({
        order_id: order._id,
        name: order.name,
        email: order.email,
        product: template.type || "",
        status: template.status || "Pending",
        variants_available: template.associated_products?.length || 0,
        products_available: {
          Black: template.black_qty || 0,
          White: template.white_qty || 0,
        },
      }))
    );
  }

  async getAssignments(sku: string) {
    return await BrandingTemplate.findOne({
      "templates.associated_products.sku": sku,
    });
  }

  async updateAssignments(sku: string, associated_products: any[]) {
    return await BrandingTemplate.updateOne(
      { "templates.associated_products.sku": sku },
      {
        $set: {
          "templates.$[template].associated_products": associated_products,
        },
      },
      {
        arrayFilters: [
          { "template.associated_products": { $elemMatch: { sku } } },
        ],
      }
    );
  }
}
