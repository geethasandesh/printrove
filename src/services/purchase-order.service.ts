import { logger } from "../winston";
import PurchaseOrder, {
  IngestionStatus,
  IPurchaseOrder,
} from "../models/purchaseOrder.model";
import TempPurchaseOrder, {
  ITempPurchaseOrder,
} from "../models/tempPurchaseOrder.model";
import { VendorService } from "./vendor.service";
import { ZohoClient } from "../utils/zoho-client";
import { zohoConfig } from "../config/zoho.config";
import { PurchaseReceive } from "../models/purchase-receive.model";
import crypto from "crypto";

interface PurchaseOrderResponse {
  date: string;
  purchaseorder_number: string;
  reference_number: string;
  vendor_name: string;
  status: string;
  total: number;
}

interface PurchaseOrderListResponse {
  id: string;
  date: string;
  purchaseorder_number: string;
  reference_number: string;
  vendor_name: string;
  status: string;
  total: number;
}

interface PurchaseOrderDetailResponse extends PurchaseOrderListResponse {
  line_items: Array<{
    item_id: string;
    line_item_id: string;
    name: string;
    description?: string;
    rate: number;
    quantity: number;
    item_total: number;
  }>;
  currency_code?: string;
  currency_symbol?: string;
  sub_total?: number;
  tax_total?: number;
  billing_address?: any;
  delivery_address?: any;
  notes?: string;
  terms?: string;
  created_time?: string;
  last_modified_time?: string;
  purchase_receives?: any[];
}

interface CreatePurchaseOrderDto {
  vendorId: string;
  poNumber?: string;
  reference: string;
  date: string;
  expectedDeliveryDate: string;
  address: string;
  status?: string; // Add status field to indicate if it should be open or draft
  items: {
    id: string;
    productId: string;
    quantity: string;
    rate: string;
    amount: string;
  }[];
}

export class PurchaseOrderService {
  async handleWebhook(poData: any): Promise<IPurchaseOrder> {
    try {
      // Log the complete raw data
      logger.info("Raw webhook payload received:", {
        dataType: typeof poData,
        keys: Object.keys(poData || {}),
      });

      // Extract purchase order data
      const purchaseOrderData = poData?.purchaseorder;

      // Validate required fields
      if (!purchaseOrderData || typeof purchaseOrderData !== "object") {
        throw new Error("Invalid purchase order data format received");
      }

      if (!purchaseOrderData.purchaseorder_id) {
        logger.error("Missing purchase order ID in data");
        throw new Error("Purchase order ID is required");
      }

      // Save data as-is
      const purchaseOrder = await PurchaseOrder.findOneAndUpdate(
        { purchaseorder_id: purchaseOrderData.purchaseorder_id },
        purchaseOrderData,
        { upsert: true, new: true }
      );

      logger.info(
        "Successfully processed PO webhook:",
        purchaseOrder.purchaseorder_number
      );
      return purchaseOrder;
    } catch (error) {
      logger.error("Error processing PO webhook:", error);
      throw error;
    }
  }

  async getPurchaseOrdersWithPagination(
    page: number = 1,
    limit: number = 10,
    search?: string
  ): Promise<{
    data: PurchaseOrderResponse[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    try {
      const skip = (page - 1) * limit;

      // Build search query
      const searchQuery = search
        ? {
            $or: [
              { purchaseorder_number: { $regex: search, $options: "i" } },
              { reference_number: { $regex: search, $options: "i" } },
              { vendor_name: { $regex: search, $options: "i" } },
              { status: { $regex: search, $options: "i" } },
            ],
          }
        : {};

      // Execute query with pagination
      // Sort by created_time first, then date as fallback
      const [purchaseOrders, total] = await Promise.all([
        PurchaseOrder.find(searchQuery)
          .sort({ created_time: -1, date: -1 })
          .skip(skip)
          .limit(limit),
        PurchaseOrder.countDocuments(searchQuery),
      ]);

      // Map the data to required format
      const mappedData: PurchaseOrderResponse[] = purchaseOrders.map((po) => ({
        date: po.date,
        purchaseorder_number: po.purchaseorder_number,
        reference_number: po.reference_number || "",
        vendor_name: po.vendor_name,
        status: po.status,
        total: po.total || 0,
        id: po.purchaseorder_id, // Include ID for reference
      }));

      return {
        data: mappedData,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      };
    } catch (error) {
      logger.error("Error fetching paginated purchase orders:", error);
      throw error;
    }
  }

  async getAllPurchaseOrdersWithoutPagination(): Promise<
    PurchaseOrderDetailResponse[]
  > {
    try {
      const purchaseOrders = await PurchaseOrder.find()
        .sort({ date: -1 })
        .lean(); // Using lean() for better performance with large datasets

      return purchaseOrders.map((po) => ({
        id: po.purchaseorder_id,
        date: po.date,
        purchaseorder_number: po.purchaseorder_number,
        reference_number: po.reference_number || "",
        vendor_name: po.vendor_name,
        status: po.status,
        total: po.total || 0,
        line_items: po.line_items || [],
        currency_code: po.currency_code,
        currency_symbol: po.currency_symbol,
        sub_total: po.sub_total,
        tax_total: po.tax_total,
        billing_address: po.billing_address,
        delivery_address: po.delivery_address,
        notes: po.notes,
        terms: po.terms,
        created_time: po.created_time,
        last_modified_time: po.last_modified_time,
      }));
    } catch (error) {
      logger.error("Error fetching all purchase orders:", error);
      throw error;
    }
  }

  async createPurchaseOrder(data: CreatePurchaseOrderDto): Promise<any> {
    try {
      // First save to temporary collection
      const tempPO = await TempPurchaseOrder.create({
        ...data,
        ingestionStatus: IngestionStatus.INGESTED,
        created_at: new Date(),
      });

      logger.info(`Created temporary PO with ID: ${tempPO._id}`);

      try {
        // Generate a unique purchase order ID (replacing Zoho's ID generation)
        // Use crypto for secure random number generation
        const randomSuffix = crypto.randomInt(1000, 9999); // 4-digit secure random number
        const poNumber =
          data.poNumber ||
          `PO-${Date.now()}-${randomSuffix}`;

        const createdPO = {
          purchaseorder_id: `po_${Date.now()}${crypto.randomInt(1000, 9999)}`,
          purchaseorder_number: poNumber,
          reference_number: data.reference,
          date: new Date(data.date).toISOString().split("T")[0],
          delivery_date: new Date(data.expectedDeliveryDate)
            .toISOString()
            .split("T")[0],
          vendor_id: data.vendorId,
          vendor_name: await this.getVendorName(data.vendorId), // You'll need to implement this method
          status: data.status || "draft",
          line_items: data.items.map((item) => ({
            item_id: item.productId,
            line_item_id: `li_${Date.now()}${crypto.randomInt(1000, 9999)}`,
            name: item.id, // You may want to fetch actual product name
            rate: parseFloat(item.rate),
            quantity: parseInt(item.quantity),
            item_total: parseFloat(item.amount),
          })),
          currency_code: "INR", // Default or configurable
          currency_symbol: "₹", // Default or configurable
          sub_total: data.items.reduce(
            (sum, item) => sum + parseFloat(item.amount),
            0
          ),
          tax_total: 0, // Calculate if needed
          total: data.items.reduce(
            (sum, item) => sum + parseFloat(item.amount),
            0
          ),
          created_time: new Date().toISOString(),
          last_modified_time: new Date().toISOString(),
        };

        logger.info("Created local purchase order:", {
          poNumber: createdPO.purchaseorder_number,
          id: createdPO.purchaseorder_id,
        });

        // Save the created PO to our database
        await PurchaseOrder.findOneAndUpdate(
          { purchaseorder_id: createdPO.purchaseorder_id },
          createdPO,
          { upsert: true, new: true }
        );

        logger.info(
          `Saved purchase order to database: ${createdPO.purchaseorder_id}`
        );

        // Delete temporary PO after successful creation
        await TempPurchaseOrder.findByIdAndDelete(tempPO._id);

        return createdPO; // Return the created purchase order
      } catch (error) {
        // Update temp PO with failed status
        await TempPurchaseOrder.findByIdAndUpdate(tempPO._id, {
          ingestionStatus: IngestionStatus.FAILED,
          syncError:
            error instanceof Error
              ? error.message
              : "Failed to create purchase order",
        });

        throw error;
      }
    } catch (error) {
      throw error;
    }
  }

  async getFailedAndPendingSyncs(): Promise<{
    failedPOs: IPurchaseOrder[];
    pendingPOs: IPurchaseOrder[];
  }> {
    try {
      // Get all failed syncs
      const failedPOs = await PurchaseOrder.find({
        ingestionStatus: IngestionStatus.FAILED,
      });

      // Get all pending syncs
      const pendingPOs = await PurchaseOrder.find({
        ingestionStatus: IngestionStatus.INGESTED,
      });

      return { failedPOs, pendingPOs };
    } catch (error) {
      logger.error("Error fetching failed and pending syncs:", error);
      throw error;
    }
  }

  async getFailedSyncs(): Promise<ITempPurchaseOrder[]> {
    try {
      return await TempPurchaseOrder.find({
        ingestionStatus: IngestionStatus.FAILED,
      }).sort({ created_at: -1 });
    } catch (error) {
      logger.error("Error fetching failed syncs:", error);
      throw error;
    }
  }

  async retryFailedSync(tempPoId: string): Promise<any> {
    try {
      const tempPO = await TempPurchaseOrder.findById(tempPoId);
      if (!tempPO) {
        throw new Error("Temporary PO not found");
      }

      // Retry logic here (similar to createPurchaseOrder)
      // ...existing sync code...
    } catch (error) {
      logger.error(`Error retrying sync for PO ${tempPoId}:`, error);
      throw error;
    }
  }

  async getPurchaseOrderById(id: string): Promise<PurchaseOrderDetailResponse> {
    try {
      const purchaseOrder = await PurchaseOrder.findOne({
        purchaseorder_id: id,
      }).lean();

      if (!purchaseOrder) {
        throw new Error("Purchase order not found");
      }

      // Find any associated purchase receives
      const purchaseReceives = await PurchaseReceive.find({
        po_id: purchaseOrder._id,
      }).lean();

      // Prepare purchase receive metadata with line items
      const purchaseReceiveData =
        purchaseReceives.length > 0
          ? purchaseReceives.map((pr) => ({
              // Essential PR metadata
              pr_id: pr.purchase_receive_id,
              date: pr.date,
              status: pr.status,
              bill_number: pr.bill_number,

              // Transform line_items to the format needed for received quantity calculation
              receive_items:
                pr.line_items?.map((item) => ({
                  item_id: item.product_id?.toString(), // Use product_id from purchase receive
                  quantity: item.received_qty, // Use received_qty for quantity
                  // Include additional useful fields
                  rejected_qty: item.rejected_qty || 0,
                  surplus_qty: item.surplus_qty || 0,
                  deficit_qty: item.deficit_qty || 0,
                  status: item.status,
                })) || [],
            }))
          : [];

      return {
        id: purchaseOrder.purchaseorder_id,
        date: purchaseOrder.date,
        purchaseorder_number: purchaseOrder.purchaseorder_number,
        reference_number: purchaseOrder.reference_number || "",
        vendor_name: purchaseOrder.vendor_name,
        status: purchaseOrder.status,
        total: purchaseOrder.total || 0,
        line_items: purchaseOrder.line_items || [],
        currency_code: purchaseOrder.currency_code,
        currency_symbol: purchaseOrder.currency_symbol,
        sub_total: purchaseOrder.sub_total,
        tax_total: purchaseOrder.tax_total,
        billing_address: purchaseOrder.billing_address,
        delivery_address: purchaseOrder.delivery_address,
        notes: purchaseOrder.notes,
        terms: purchaseOrder.terms,
        created_time: purchaseOrder.created_time,
        last_modified_time: purchaseOrder.last_modified_time,
        // Add purchase receive metadata with line items
        purchase_receives: purchaseReceiveData,
      };
    } catch (error) {
      logger.error(`Error fetching purchase order with ID ${id}:`, error);
      throw error;
    }
  }

  async markPurchaseOrderAsOpen(purchaseOrderId: string): Promise<any> {
    try {
      // Check if the purchase order exists in our database
      const existingPO = await PurchaseOrder.findOne({
        purchaseorder_id: purchaseOrderId,
      });

      if (!existingPO) {
        throw new Error(`Purchase order ${purchaseOrderId} not found`);
      }

      // Check if the PO is already open
      if (existingPO.status === "open") {
        logger.info(`Purchase order ${purchaseOrderId} is already open`);
        return existingPO;
      }

      logger.info(`Marking PO ${purchaseOrderId} as open`);

      // Update the PO in our database
      const updatedPO = await PurchaseOrder.findOneAndUpdate(
        { purchaseorder_id: purchaseOrderId },
        {
          status: "open",
          last_modified_time: new Date().toISOString(),
        },
        { new: true }
      );

      logger.info(
        `Updated purchase order ${purchaseOrderId} status to open in database`
      );

      return updatedPO;
    } catch (error) {
      logger.error(
        `Error marking purchase order ${purchaseOrderId} as open:`,
        error
      );
      throw error;
    }
  }

  async downloadPurchaseOrderPDF(purchaseOrderId: string): Promise<Buffer> {
    try {
      logger.info(`Generating PDF for purchase order ${purchaseOrderId}`);

      // Get purchase order data from database
      const poData = await PurchaseOrder.findOne({
        purchaseorder_id: purchaseOrderId,
      });

      if (!poData) {
        throw new Error(`Purchase order ${purchaseOrderId} not found`);
      }

      // Initialize PDF document
      const PDFDocument = require("pdfkit");
      const doc = new PDFDocument({
        margins: { top: 50, bottom: 50, left: 50, right: 50 },
        size: "A4",
      });

      // Create a buffer to store PDF data
      const buffers: Buffer[] = [];
      doc.on("data", (buffer: Buffer) => buffers.push(buffer));

      const pdfPromise = new Promise<Buffer>((resolve, reject) => {
        doc.on("end", () => {
          const pdfBuffer = Buffer.concat(buffers);
          logger.info(`Successfully generated PDF for PO ${purchaseOrderId}`);
          resolve(pdfBuffer);
        });

        doc.on("error", (error: Error) => {
          logger.error(`Error generating PDF: ${error}`);
          reject(error);
        });
      });

      // Start building the PDF
      // Company logo/header
      doc
        .fontSize(16)
        .font("Helvetica-Bold")
        .text("PRINTROVE", { align: "center" });
      doc.moveDown(0.5);

      // Purchase Order header
      doc.fontSize(14).text(`Purchase Order #${poData.purchaseorder_number}`, {
        align: "center",
      });
      doc.moveDown();

      // Status badge
      const statusColor =
        poData.status === "open"
          ? "#34D399"
          : poData.status === "draft"
          ? "#60A5FA"
          : poData.status === "billed"
          ? "#34D399"
          : poData.status === "closed"
          ? "#FBBF24"
          : poData.status === "cancelled"
          ? "#EF4444"
          : "#6B7280";

      doc
        .fillColor(statusColor)
        .fontSize(10)
        .text(poData.status.toUpperCase(), { align: "right" });

      doc.fillColor("black");
      doc.moveDown();

      // Top section (Date and reference info)
      doc.fontSize(10).font("Helvetica");
      doc.text(`Date: ${new Date(poData.date).toLocaleDateString("en-IN")}`);
      doc.text(`Reference: ${poData.reference_number || "-"}`);
      if (poData.delivery_date) {
        doc.text(
          `Expected Delivery: ${new Date(
            poData.delivery_date
          ).toLocaleDateString("en-IN")}`
        );
      }
      doc.moveDown();

      // Vendor information
      doc.fontSize(12).font("Helvetica-Bold").text("Vendor:");
      doc.fontSize(10).font("Helvetica");
      doc.text(`${poData.vendor_name}`);

      if (poData.billing_address) {
        const address = poData.billing_address;
        doc.text(
          [
            address.attention || "",
            address.address || "",
            address.street2 || "",
            [address.city || "", address.state || "", address.zip || ""]
              .filter(Boolean)
              .join(", "),
            address.country || "",
          ]
            .filter(Boolean)
            .join("\n")
        );
      }
      doc.moveDown(2);

      // Table header
      const startX = 50;
      const itemColWidth = 200;
      const qtyColWidth = 70;
      const rateColWidth = 100;
      const amtColWidth = 100;

      doc.font("Helvetica-Bold").fontSize(10);
      doc.text("Item", startX, doc.y);
      doc.text("Quantity", startX + itemColWidth, doc.y);
      doc.text("Rate", startX + itemColWidth + qtyColWidth, doc.y);
      doc.text(
        "Amount",
        startX + itemColWidth + qtyColWidth + rateColWidth,
        doc.y
      );

      doc
        .moveTo(startX, doc.y + 15)
        .lineTo(
          startX + itemColWidth + qtyColWidth + rateColWidth + amtColWidth,
          doc.y + 15
        )
        .stroke();

      doc.moveDown();

      // Table content
      doc.font("Helvetica").fontSize(10);

      if (poData.line_items && poData.line_items.length > 0) {
        poData.line_items.forEach((item: any) => {
          const y = doc.y;
          doc.text(item.name || item.description || "-", startX, y, {
            width: itemColWidth - 10,
          });
          doc.text(item.quantity?.toString() || "", startX + itemColWidth, y);
          doc.text(
            formatCurrency(item.rate || 0, poData.currency_symbol || "₹"),
            startX + itemColWidth + qtyColWidth,
            y
          );
          doc.text(
            formatCurrency(item.item_total || 0, poData.currency_symbol || "₹"),
            startX + itemColWidth + qtyColWidth + rateColWidth,
            y
          );
          doc.moveDown();
        });
      } else {
        doc.text("No items found", startX, doc.y);
        doc.moveDown();
      }

      // Separator line
      doc
        .moveTo(startX, doc.y + 5)
        .lineTo(
          startX + itemColWidth + qtyColWidth + rateColWidth + amtColWidth,
          doc.y + 5
        )
        .stroke();
      doc.moveDown();

      // Summary
      doc.font("Helvetica-Bold").fontSize(10);
      doc.text("Sub Total:", startX + itemColWidth + qtyColWidth, doc.y);
      doc.text(
        formatCurrency(poData.sub_total || 0, poData.currency_symbol || "₹"),
        startX + itemColWidth + qtyColWidth + rateColWidth,
        doc.y
      );
      doc.moveDown(0.5);

      if (poData.tax_total) {
        doc.text("Tax:", startX + itemColWidth + qtyColWidth, doc.y);
        doc.text(
          formatCurrency(poData.tax_total || 0, poData.currency_symbol || "₹"),
          startX + itemColWidth + qtyColWidth + rateColWidth,
          doc.y
        );
        doc.moveDown(0.5);
      }

      doc.fontSize(12);
      doc.text("Total:", startX + itemColWidth + qtyColWidth, doc.y);
      doc.text(
        formatCurrency(poData.total || 0, poData.currency_symbol || "₹"),
        startX + itemColWidth + qtyColWidth + rateColWidth,
        doc.y
      );

      // Notes section
      if (poData.notes) {
        doc.moveDown(2);
        doc.fontSize(11).font("Helvetica-Bold").text("Notes:");
        doc.fontSize(10).font("Helvetica").text(poData.notes);
      }

      // Terms section
      if (poData.terms) {
        doc.moveDown(2);
        doc.fontSize(11).font("Helvetica-Bold").text("Terms & Conditions:");
        doc.fontSize(10).font("Helvetica").text(poData.terms);
      }

      // Footer
      const pageHeight = doc.page.height;
      doc
        .fontSize(8)
        .text(
          `Generated on ${new Date().toLocaleString()}`,
          50,
          pageHeight - 50,
          { align: "center" }
        );

      // Finalize the PDF
      doc.end();

      // Return the compiled PDF buffer
      return pdfPromise;
    } catch (error) {
      logger.error(
        `Error generating PDF for purchase order ${purchaseOrderId}:`,
        error
      );
      throw error;
    }
  }

  private async getVendorName(vendorId: string): Promise<string> {
    try {
      // You should implement this based on your vendor data model
      // Example implementation:
      const vendorService = new VendorService();
      const vendor = await vendorService.getVendorByContactId(vendorId);
      const fullName = vendor && vendor.contact_name;
      return fullName || "Unknown Vendor";
    } catch (error) {
      logger.error(`Error fetching vendor name for ID ${vendorId}:`, error);
      return "Unknown Vendor";
    }
  }
}

// Helper function to format currency
function formatCurrency(amount: number, symbol: string): string {
  return `${symbol} ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
