import { logger } from "../winston";
import Bill, { IBill } from "../models/bill.model";
import TempBill from "../models/tempBill.model"; // Ensure this path is correct
import { IngestionStatus } from "../models/purchaseOrder.model";
import { ZohoClient } from "../utils/zoho-client";
import { zohoConfig } from "../config/zoho.config";
import mongoose from "mongoose";
import Vendor from "../models/vendor.model"; // Add this import

interface BillResponse {
  date: string;
  bill_number: string;
  reference_number: string;
  vendor_name: string;
  status: string;
  total: number;
}

interface BillDetailResponse extends BillResponse {
  bill_id: string;
  vendor_id: string;
  currency_code?: string;
  currency_symbol?: string;
  sub_total?: number;
  tax_total?: number;
  line_items: Array<{
    item_id: string;
    line_item_id: string;
    name: string;
    description?: string;
    rate: number;
    quantity: number;
    item_total: number;
    sku?: string;
  }>;
  billing_address?: any;
  delivery_address?: any;
  notes?: string;
  terms?: string;
  created_time?: string;
  last_modified_time?: string;
}

interface CreateBillDto {
  vendorId: string;
  purchaseOrders: string[];
  reference: string;
  billNumber: string; // Add this line
  billDate: string;
  dueDate: string;
  items: {
    id: string;
    productId: string;
    quantity: string;
    rate: string;
    amount: string;
  }[];
}

export class BillService {
  async handleWebhook(billData: any): Promise<IBill> {
    try {
      // Log the complete raw data
      logger.info("Raw bill webhook payload received:", {
        dataType: typeof billData,
        keys: Object.keys(billData || {}),
      });

      // Extract bill data
      const rawBillData = billData?.bill;

      // Validate required fields
      if (!rawBillData || typeof rawBillData !== "object") {
        throw new Error("Invalid bill data format received");
      }

      if (!rawBillData.bill_id) {
        logger.error("Missing bill ID in data");
        throw new Error("Bill ID is required");
      }

      // Save data as-is
      const bill = await Bill.findOneAndUpdate(
        { bill_id: rawBillData.bill_id },
        rawBillData,
        { upsert: true, new: true }
      );

      logger.info("Successfully processed bill webhook:", bill.bill_number);
      return bill;
    } catch (error) {
      logger.error("Error processing bill webhook:", error);
      throw error;
    }
  }

  async getBillsWithPagination(
    page: number = 1,
    limit: number = 10,
    search?: string
  ): Promise<{
    data: BillResponse[];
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
              { bill_number: { $regex: search, $options: "i" } },
              { reference_number: { $regex: search, $options: "i" } },
              { vendor_name: { $regex: search, $options: "i" } },
              { status: { $regex: search, $options: "i" } },
            ],
          }
        : {};

      // Execute query with pagination
      // Sort by created_time first, then date as fallback
      const [bills, total] = await Promise.all([
        Bill.find(searchQuery)
          .sort({ created_time: -1, date: -1 })
          .skip(skip)
          .limit(limit),
        Bill.countDocuments(searchQuery),
      ]);

      // Map the data to required format
      const mappedData: BillResponse[] = bills.map((bill) => ({
        date: bill.date,
        bill_number: bill.bill_number,
        reference_number: bill.reference_number || "",
        vendor_name: bill.vendor_name,
        status: bill.status,
        total: bill.total || 0,
        id: bill.id, // Ensure ID is included
      }));

      return {
        data: mappedData,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      };
    } catch (error) {
      logger.error("Error fetching paginated bills:", error);
      throw error;
    }
  }

  async getAllBillsWithoutPagination(): Promise<BillDetailResponse[]> {
    try {
      const bills = await Bill.find().sort({ date: -1 }).lean();

      return bills.map((bill) => ({
        bill_id: bill.bill_id,
        date: bill.date,
        bill_number: bill.bill_number,
        reference_number: bill.reference_number || "",
        vendor_id: bill.vendor_id,
        vendor_name: bill.vendor_name,
        status: bill.status,
        total: bill.total || 0,
        currency_code: bill.currency_code,
        currency_symbol: bill.currency_symbol,
        sub_total: bill.sub_total,
        tax_total: bill.tax_total,
        line_items: bill.line_items || [],
        billing_address: bill.billing_address,
        delivery_address: bill.delivery_address,
        notes: bill.notes,
        terms: bill.terms,
        created_time: bill.created_time,
        last_modified_time: bill.last_modified_time,
      }));
    } catch (error) {
      logger.error("Error fetching all bills:", error);
      throw error;
    }
  }

  async createBill(data: CreateBillDto): Promise<any> {
    try {
      // First save to temporary collection for tracking
      const tempBill = await TempBill.create({
        ...data,
        ingestionStatus: IngestionStatus.INGESTED,
        created_at: new Date(),
      });

      logger.info(`Created temporary Bill with ID: ${tempBill._id}`);

      try {
        // Get Zoho client instance
        const restClient = ZohoClient.getInstance().getClient();

        let zohoVendorId = data.vendorId;

        // Check if it's a MongoDB ObjectId
        if (mongoose.Types.ObjectId.isValid(data.vendorId)) {
          // It's a MongoDB ObjectId, fetch the vendor document
          logger.info(
            `Vendor ID is a MongoDB ObjectId, fetching vendor document...`
          );
          const vendor = await Vendor.findById(data.vendorId);

          if (!vendor) {
            logger.error(`Vendor not found for ID: ${data.vendorId}`);
            throw new Error(`Vendor with ID ${data.vendorId} not found`);
          }

          if (!vendor.contact_id) {
            logger.error(`Vendor ${data.vendorId} has no contact_id`);
            throw new Error(
              `Vendor ${data.vendorId} has no contact_id for Zoho integration`
            );
          }

          zohoVendorId = vendor.contact_id;
          logger.info(`Using vendor contact ID for Zoho: ${zohoVendorId}`);
        } else {
          // Assume it's already a Zoho contact ID
          logger.info(`Using provided vendor ID directly: ${zohoVendorId}`);
        }

        // Format the data for Zoho Books API
        const zohoPayload = {
          vendor_id: zohoVendorId,
          currency_id: "460000000000099", // Default INR
          bill_number: data.billNumber,
          date: new Date(data.billDate).toISOString().split("T")[0],
          due_date: new Date(data.dueDate).toISOString().split("T")[0],
          reference_number: data.reference,
          purchaseorder_ids: data.purchaseOrders,
          line_items: data.items
            .filter((item) => item.productId && item.quantity)
            .map((item) => ({
              item_id: item.productId,
              rate: parseFloat(item.rate),
              quantity: parseInt(item.quantity),
            })),
          payment_terms: 0,
          payment_terms_label: "Due on Receipt",
          is_inclusive_tax: false,
          notes: "Created via Printrove app",
        };

        logger.info("Zoho Payload:" + JSON.stringify(zohoPayload));

        // Make API call to Zoho Books
        const response = await restClient.post(
          `${zohoConfig.booksUrl}/bills?organization_id=${zohoConfig.organizationId}`,
          zohoPayload
        );

        // Extract bill data from response
        const billData = response.data?.bill;

        if (billData && billData.bill_id) {
          // Store bill in MongoDB
          logger.info(`Saving bill ${billData.bill_id} to database`);

          await Bill.findOneAndUpdate({ bill_id: billData.bill_id }, billData, {
            upsert: true,
            new: true,
          });

          logger.info(
            `Successfully saved bill ${billData.bill_id} to database`
          );
        } else {
          logger.warn("No bill data or bill_id received from Zoho");
        }

        // Delete temporary bill after successful creation
        await TempBill.findByIdAndDelete(tempBill._id);

        return {
          success: true,
          message: "Bill created successfully",
          billId: billData?.bill_id || null,
          data: billData || null, // Include the bill data in the response
        };
      } catch (error) {
        // Update temp bill with failed status
        await TempBill.findByIdAndUpdate(tempBill._id, {
          ingestionStatus: IngestionStatus.FAILED,
          syncError:
            error instanceof Error ? error.message : "Failed to sync with Zoho",
        });

        throw error;
      }
    } catch (error) {
      throw error;
    }
  }

  async getBillById(id: string): Promise<BillDetailResponse> {
    try {
      const bill = await Bill.findOne({ _id: id }).lean();

      if (!bill) {
        throw new Error(`Bill with ID ${id} not found`);
      }

      return {
        bill_id: bill.bill_id,
        date: bill.date,
        bill_number: bill.bill_number,
        reference_number: bill.reference_number || "",
        vendor_id: bill.vendor_id,
        vendor_name: bill.vendor_name,
        status: bill.status,
        total: bill.total || 0,
        currency_code: bill.currency_code,
        currency_symbol: bill.currency_symbol,
        sub_total: bill.sub_total,
        tax_total: bill.tax_total,
        line_items: bill.line_items || [],
        billing_address: bill.billing_address,
        delivery_address: bill.delivery_address,
        notes: bill.notes,
        terms: bill.terms,
        created_time: bill.created_time,
        last_modified_time: bill.last_modified_time,
      };
    } catch (error) {
      logger.error(`Error fetching bill with ID ${id}:`, error);
      throw error;
    }
  }
}
