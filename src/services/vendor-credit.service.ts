import { logger } from "../winston";
import VendorCredit, { IVendorCredit } from "../models/vendorCredit.model";
import Vendor from "../models/vendor.model";
import Product from "../models/product.model";
import ProductItem from "../models/productItem.model";
import { Types } from "mongoose";

interface CreateVendorCreditDto {
  vendor_id: string;
  reference_number: string;
  purchase_bill_reference?: string;
  date: string;
  line_items: Array<{
    item_id: string;
    quantity: number;
    rate: number;
  }>;
}

interface DraftVendorCreditDto {
  vendor_id: string;
  reference_number?: string;
  purchase_bill_reference?: string;
  date?: string;
  line_items?: Array<{
    item_id?: string;
    quantity?: number;
    rate?: number;
  }>;
}

export class VendorCreditService {
  async handleWebhook(data: any): Promise<IVendorCredit> {
    try {
      logger.info("Raw vendor credit webhook payload received:", {
        dataType: typeof data,
        keys: Object.keys(data || {}),
      });

      const vendorCreditData = data?.vendor_credit;

      if (!vendorCreditData || typeof vendorCreditData !== "object") {
        throw new Error("Invalid vendor credit data format received");
      }

      if (!vendorCreditData.vendor_credit_id) {
        logger.error("Missing vendor credit ID in data");
        throw new Error("Vendor credit ID is required");
      }

      // Find the vendor in our database using contact_id from Zoho
      const vendor = await Vendor.findOne({
        contact_id: vendorCreditData.vendor_id,
      });

      // Prepare a clean object with only the fields we want to save
      const vendorCreditToSave = {
        vendor_credit_id: vendorCreditData.vendor_credit_id,
        vendor_credit_number: vendorCreditData.vendor_credit_number,
        vendor_id: vendor ? vendor._id : vendorCreditData.vendor_id, // Use our internal ID if found
        vendor_name: vendorCreditData.vendor_name,
        reference_number: vendorCreditData.reference_number,
        date: vendorCreditData.date,
        status: vendorCreditData.status,
        total: vendorCreditData.total,
        total_formatted: vendorCreditData.total_formatted,
        currency_code: vendorCreditData.currency_code,
        currency_symbol: vendorCreditData.currency_symbol,
        notes: vendorCreditData.notes,
        // Handle line items safely
        line_items:
          vendorCreditData.line_items?.map((item: any) => ({
            line_item_id: item.line_item_id,
            item_name: item.name,
            quantity: item.quantity,
            rate: item.rate,
            item_total: item.item_total,
            // You can add more fields as needed
          })) || [],
        last_modified_time: new Date(),
      };

      const vendorCredit = await VendorCredit.findOneAndUpdate(
        { vendor_credit_id: vendorCreditData.vendor_credit_id },
        vendorCreditToSave,
        { upsert: true, new: true }
      );

      logger.info(
        "Successfully processed vendor credit webhook:",
        vendorCredit.vendor_credit_id
      );
      return vendorCredit;
    } catch (error) {
      logger.error("Error processing vendor credit webhook:", error);
      throw error;
    }
  }

  async createVendorCredit(
    data: CreateVendorCreditDto
  ): Promise<IVendorCredit> {
    try {
      const vendor = await Vendor.findOne({ contact_id: data.vendor_id });
      if (!vendor) {
        throw new Error(`Vendor not found with contact_id: ${data.vendor_id}`);
      }

      const processedLineItems = data.line_items.map((item) => ({
        item_id: item.item_id,
        quantity: item.quantity,
        rate: item.rate,
        unit: "nos",
        product_name: "Unknown Product",
      }));

      const total = processedLineItems.reduce(
        (sum, item) => sum + item.quantity * item.rate,
        0
      );

      const vendorCreditId = `VC-${Date.now()}-${Math.floor(
        Math.random() * 1000
      )}`;

      const vendorCredit = await VendorCredit.create({
        vendor_credit_id: vendorCreditId,
        vendor_credit_number: vendorCreditId, // Use the generated ID
        vendor_id: vendor.id,
        vendor_name:
          vendor.contact_name || vendor.company_name || "Unknown Vendor",
        reference_number: data.reference_number,
        purchase_bill_reference: data.purchase_bill_reference || null,
        date: data.date,
        status: "active",
        total: total,
        total_formatted: `₹${total.toFixed(2)}`,
        currency_code: "INR",
        currency_symbol: "₹",
        line_items: processedLineItems,
        created_time: new Date(),
        last_modified_time: new Date(),
      });

      logger.info(
        `Vendor credit created successfully with ID: ${vendorCreditId}`
      );

      return vendorCredit;
    } catch (error) {
      logger.error("Error creating vendor credit:", {
        error: error instanceof Error ? error.message : "Unknown error",
        vendor_id: data.vendor_id,
        reference_number: data.reference_number,
      });
      throw error;
    }
  }

  async saveDraftVendorCredit(
    data: DraftVendorCreditDto
  ): Promise<IVendorCredit> {
    try {
      if (!data.vendor_id) {
        throw new Error("Vendor ID is required for drafts");
      }

      const vendor = await Vendor.findOne({ contact_id: data.vendor_id });
      if (!vendor) {
        throw new Error(`Vendor not found with contact_id: ${data.vendor_id}`);
      }

      const draftId = `DRAFT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      const draftVendorCredit = await VendorCredit.create({
        vendor_credit_id: draftId,
        vendor_credit_number: draftId,
        vendor_id: vendor.id,
        vendor_name:
          vendor.contact_name || vendor.company_name || "Unknown Vendor",
        reference_number: data.reference_number || null,
        purchase_bill_reference: data.purchase_bill_reference || null,
        date: data.date || new Date(),
        status: "draft",
        total: 0,
        total_formatted: "₹0.00",
        currency_code: "INR",
        currency_symbol: "₹",
        line_items: data.line_items || [],
        created_time: new Date(),
        last_modified_time: new Date(),
      });

      logger.info(`Draft vendor credit saved with ID: ${draftId}`);

      return draftVendorCredit;
    } catch (error) {
      logger.error("Error saving draft vendor credit:", {
        error: error instanceof Error ? error.message : "Unknown error",
        vendor_id: data.vendor_id,
      });
      throw error;
    }
  }

  async updateVendorCreditStatus(
    vendorCreditId: string,
    status: "draft" | "active"
  ): Promise<IVendorCredit> {
    try {
      const vendorCredit = await VendorCredit.findById(vendorCreditId);
      if (!vendorCredit) {
        throw new Error(`Vendor credit not found with ID: ${vendorCreditId}`);
      }

      vendorCredit.status = status;
      vendorCredit.last_modified_time = new Date();

      if (status === "active" && vendorCredit.status === "draft") {
        logger.info(`Activating draft vendor credit: ${vendorCreditId}`);
      }

      await vendorCredit.save();
      logger.info(
        `Vendor credit status updated to ${status}: ${vendorCreditId}`
      );

      return vendorCredit;
    } catch (error) {
      logger.error("Error updating vendor credit status:", {
        error: error instanceof Error ? error.message : "Unknown error",
        vendorCreditId,
        status,
      });
      throw error;
    }
  }

  async completeDraftVendorCredit(
    vendorCreditId: string,
    updateData: {
      reference_number?: string;
      purchase_bill_reference?: string;
      date?: string;
      line_items?: Array<{
        item_id: string;
        quantity: number;
        rate: number;
      }>;
    }
  ): Promise<IVendorCredit> {
    try {
      const vendorCredit = await VendorCredit.findById(vendorCreditId);
      if (!vendorCredit) {
        throw new Error(`Vendor credit not found with ID: ${vendorCreditId}`);
      }

      if (vendorCredit.status !== "draft") {
        throw new Error("Only draft vendor credits can be completed");
      }

      if (updateData.reference_number) {
        vendorCredit.reference_number = updateData.reference_number;
      }

      if (updateData.purchase_bill_reference) {
        vendorCredit.purchase_bill_reference =
          updateData.purchase_bill_reference;
      }

      if (updateData.date) {
        vendorCredit.date = updateData.date;
      }

      if (updateData.line_items && updateData.line_items.length > 0) {
        const processedLineItems = await Promise.all(
          updateData.line_items.map(async (item) => {
            if (
              !item.item_id ||
              item.quantity === undefined ||
              item.rate === undefined
            ) {
              throw new Error(
                "All line item fields (item_id, quantity, rate) are required when completing a draft"
              );
            }

            const product = await Product.findById(item.item_id);
            if (!product) {
              throw new Error(`Product not found with ID: ${item.item_id}`);
            }

            return {
              item_id: item.item_id,
              quantity: item.quantity,
              rate: item.rate,
              unit: "nos",
              product_name: product.title || "Unknown Product",
              //sku: product.sku || "No SKU",
            };
          })
        );

        vendorCredit.line_items = processedLineItems;

        const total = processedLineItems.reduce(
          (sum, item) => sum + item.quantity * item.rate,
          0
        );
        vendorCredit.total = total;
        vendorCredit.total_formatted = `₹${total.toFixed(2)}`;
      }

      vendorCredit.last_modified_time = new Date();
      await vendorCredit.save();

      logger.info(`Draft vendor credit completed: ${vendorCreditId}`);
      return vendorCredit;
    } catch (error) {
      logger.error("Error completing draft vendor credit:", {
        error: error instanceof Error ? error.message : "Unknown error",
        vendorCreditId,
      });
      throw error;
    }
  }

  /**
   * Get vendor credits with pagination, search, and date filtering
   * @param page - Page number (default: 1)
   * @param limit - Number of items per page (default: 10)
   * @param search - Optional search term for text-based filtering
   * @param days - Optional number of days to filter by (e.g., 30 for last 30 days)
   * @returns Paginated vendor credits with metadata
   */
  async getVendorCreditsWithPagination(
    page: number = 1,
    limit: number = 10,
    search?: string,
    days?: number
  ) {
    try {
      const skip = (page - 1) * limit;

      let searchQuery: any = {};

      if (search) {
        searchQuery.$or = [
          { vendor_credit_number: { $regex: search, $options: "i" } },
          { reference_number: { $regex: search, $options: "i" } },
          { purchase_bill_reference: { $regex: search, $options: "i" } },
          { vendor_name: { $regex: search, $options: "i" } },
          { status: { $regex: search, $options: "i" } },
        ];
      }

      if (days && days > 0) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - days);

        logger.info(
          `Date filtering: looking for dates >= ${cutoffDate.toISOString()}, current date: ${new Date().toISOString()}`
        );

        const cutoffDateString = cutoffDate.toISOString().split("T")[0];

        const dateFilter = { date: { $gte: cutoffDateString } };

        if (Object.keys(searchQuery).length > 0) {
          searchQuery = {
            $and: [searchQuery, dateFilter],
          };
        } else {
          searchQuery = dateFilter;
        }

        logger.info(
          `Final search query with date filter:`,
          JSON.stringify(searchQuery, null, 2)
        );
      }

      const [vendorCredits, total] = await Promise.all([
        VendorCredit.find(searchQuery, {
          date: 1,
          vendor_credit_number: 1,
          reference_number: 1,
          purchase_bill_reference: 1,
          vendor_name: 1,
          status: 1,
          total: 1,
          total_formatted: 1,
        })
          .sort({ created_time: -1 })
          .skip(skip)
          .limit(limit),
        VendorCredit.countDocuments(searchQuery),
      ]);

      const formattedData = vendorCredits.map((credit) => ({
        date: credit.date,
        creditNumber: credit.vendor_credit_number,
        purchaseBill: credit.purchase_bill_reference || credit.reference_number,
        vendorName: credit.vendor_name,
        status: credit.status,
        id: credit.id.toString(),
        amount: {
          value: credit.total,
          formatted: credit.total_formatted,
        },
      }));

      return {
        data: formattedData,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
        filters: {
          search: search || null,
          days: days || null,
          dateRange: days ? `Last ${days} days` : "All time",
        },
      };
    } catch (error) {
      logger.error("Error fetching paginated vendor credits:", error);
      throw error;
    }
  }

  /**
   * Convenience method to get vendor credits for a specific date range
   * @param days - Number of days to look back from today
   * @param page - Page number (default: 1)
   * @param limit - Number of items per page (default: 10)
   * @returns Paginated vendor credits for the specified date range
   */
  async getVendorCreditsByDateRange(
    days: number,
    page: number = 1,
    limit: number = 10
  ) {
    try {
      if (!days || days <= 0) {
        throw new Error("Days parameter must be a positive number");
      }

      return this.getVendorCreditsWithPagination(page, limit, undefined, days);
    } catch (error) {
      logger.error("Error fetching vendor credits by date range:", error);
      throw error;
    }
  }

  async getVendorCreditById(id: string) {
    try {
      logger.info("Fetching vendor credit by ID:", id);

      // Instead of trying to populate fields that don't exist as references,
      // just fetch the vendor credit by ID
      const vendorCredit = await VendorCredit.findById(id);

      if (!vendorCredit) {
        logger.warn(`Vendor credit with ID ${id} not found`);
        return null;
      }

      // Resolve product names for items missing product_name using Product or ProductItem
      const items: any[] = (vendorCredit as any).line_items || [];
      const uniqueIds = Array.from(
        new Set(
          items
            .map((it) => it.item_id || it.line_item_id)
            .filter((v) => typeof v === "string" && v.length > 0)
        )
      );

      const idToName = new Map<string, string>();

      await Promise.all(
        uniqueIds.map(async (itemId: string) => {
          try {
            // Try Product by ObjectId
            if (Types.ObjectId.isValid(itemId)) {
              const product = await Product.findById(itemId).lean();
              if (product && (product as any).title) {
                idToName.set(itemId, (product as any).title as string);
                return;
              }
              // Also try ProductItem by _id if stored that way
              const productItemById = await (ProductItem as any)
                .findById(itemId)
                .lean();
              if (productItemById && (productItemById as any).name) {
                idToName.set(itemId, (productItemById as any).name as string);
                return;
              }
            }

            // Try ProductItem by Zoho item_id
            const productItem = await (ProductItem as any)
              .findOne({ item_id: itemId })
              .lean();
            if (productItem && (productItem as any).name) {
              idToName.set(itemId, (productItem as any).name as string);
              return;
            }
          } catch (e) {
            logger.warn("Failed to resolve product name for vendor credit item", {
              itemId,
              error: e instanceof Error ? e.message : String(e),
            });
          }
        })
      );

      // Format the response to match your frontend expectations
      return {
        id: vendorCredit.id.toString(),
        date: (vendorCredit as any).date,
        creditNumber: (vendorCredit as any).vendor_credit_number,
        purchaseBill:
          (vendorCredit as any).purchase_bill_reference ||
          (vendorCredit as any).reference_number,
        vendorName: (vendorCredit as any).vendor_name,
        vendorId: (vendorCredit as any).vendor_id,
        reference: (vendorCredit as any).reference_number,
        status: (vendorCredit as any).status,
        notes: (vendorCredit as any).notes || "",
        amount: {
          value: (vendorCredit as any).total,
          formatted: (vendorCredit as any).total_formatted,
        },
        items:
          items.map((item: any) => {
            const id = item.item_id || item.line_item_id || String(item._id);
            const resolvedName = idToName.get(id);
            return {
              id,
              productName:
                item.product_name || item.item_name || resolvedName || "Unknown Product",
              quantity: item.quantity || 0,
              rate: item.rate || 0,
              amount: item.item_total || item.quantity * item.rate || 0,
            };
          }) || [],
      };
    } catch (error) {
      logger.error("Error fetching vendor credit by ID:", error);
      throw error;
    }
  }

  async updateVendorCredit(
    vendorCreditId: string,
    updateData: {
      reference_number?: string;
      purchase_bill_reference?: string;
      date?: string;
      notes?: string;
      line_items?: Array<{
        item_id: string;
        quantity: number;
        rate: number;
      }>;
    }
  ): Promise<IVendorCredit> {
    try {
      const vendorCredit = await VendorCredit.findById(vendorCreditId);
      if (!vendorCredit) {
        throw new Error(`Vendor credit not found with ID: ${vendorCreditId}`);
      }

      if (updateData.reference_number !== undefined) {
        vendorCredit.reference_number = updateData.reference_number;
      }
      if (updateData.purchase_bill_reference !== undefined) {
        vendorCredit.purchase_bill_reference = updateData.purchase_bill_reference;
      }
      if (updateData.date !== undefined) {
        vendorCredit.date = updateData.date;
      }
      if (updateData.notes !== undefined) {
        (vendorCredit as any).notes = updateData.notes;
      }

      if (updateData.line_items && updateData.line_items.length > 0) {
        const processedLineItems = await Promise.all(
          updateData.line_items.map(async (item) => {
            const product = await Product.findById(item.item_id);
            if (!product) {
              throw new Error(`Product not found with ID: ${item.item_id}`);
            }
            return {
              item_id: item.item_id,
              quantity: item.quantity,
              rate: item.rate,
              unit: "nos",
              product_name: product.title || "Unknown Product",
            };
          })
        );

        vendorCredit.line_items = processedLineItems as any;

        const total = processedLineItems.reduce(
          (sum, item) => sum + item.quantity * item.rate,
          0
        );
        vendorCredit.total = total;
        vendorCredit.total_formatted = `₹${total.toFixed(2)}`;
      }

      vendorCredit.last_modified_time = new Date();
      await vendorCredit.save();

      logger.info(`Vendor credit updated: ${vendorCreditId}`);
      return vendorCredit;
    } catch (error) {
      logger.error("Error updating vendor credit:", {
        error: error instanceof Error ? error.message : "Unknown error",
        vendorCreditId,
      });
      throw error;
    }
  }

  async deleteVendorCredit(vendorCreditId: string) {
    try {
      const deleted = await VendorCredit.findByIdAndDelete(vendorCreditId);
      if (!deleted) {
        throw new Error(`Vendor credit not found with ID: ${vendorCreditId}`);
      }
      logger.info(`Vendor credit deleted: ${vendorCreditId}`);
      return true;
    } catch (error) {
      logger.error("Error deleting vendor credit:", {
        error: error instanceof Error ? error.message : "Unknown error",
        vendorCreditId,
      });
      throw error;
    }
  }
}
