import axios, { AxiosInstance } from "axios";
import { zohoConfig } from "../config/zoho.config";
import ZohoToken, { IZohoToken } from "../models/ZohoToken.model";
import { logger } from "../winston";
import Vendor, { IVendor } from "../models/vendor.model";
import { VendorDetailsResponse } from "../interfaces/vendor-details.interface";
import Bill from "../models/bill.model";
import PurchaseOrder from "../models/purchaseOrder.model";
import VendorCredit from "../models/vendorCredit.model";
import { SyncQueueService } from "./syncQueue.service";
import { AdminNotificationService } from "./adminNotification.service";

interface VendorResponse {
  contact_name: string;
  company_name: string;
  email: string;
  phone: string;
  status: string;
}

interface Vendor {
  id: string;
  contact_id: string;
  vendorName: string;
  companyName: string;
  email: string;
  phone: string;
  payables: number;
}

export class VendorService {
  private readonly restClient: AxiosInstance;
  private readonly syncQueueService: SyncQueueService;
  private readonly notificationService: AdminNotificationService;

  constructor() {
    this.restClient = axios.create({
      baseURL: zohoConfig.booksUrl,
      headers: {
        "Content-Type": "application/json",
      },
    });
    this.syncQueueService = new SyncQueueService();
    this.notificationService = new AdminNotificationService();

    // Add request interceptor to handle authentication
    this.restClient.interceptors.request.use(
      async (config) => {
        const token = await this.getValidToken();
        if (token) {
          config.headers[
            "Authorization"
          ] = `${token.token_type} ${token.access_token}`;
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );
  }

  private async getValidToken(): Promise<IZohoToken | null> {
    try {
      const token = await ZohoToken.findOne({ brandId: "zoho" });
      if (!token) {
        throw new Error("No token found for Zoho");
      }

      const expirationTime = new Date(
        token.fetched_at.getTime() + token.expires_in * 1000 - 300000
      );

      if (new Date() > expirationTime) {
        // Token has expired, refresh it
        await this.refreshAccessToken(token.refresh_token);
        // Fetch the new token after refresh
        return await ZohoToken.findOne({ brandId: "zoho" });
      }

      return token;
    } catch (error) {
      console.error("Error getting token:", error);
      throw error;
    }
  }

  async refreshAccessToken(refreshToken: string): Promise<void> {
    await this.fetchTokenFromZoho("refresh_token", null, refreshToken);
  }

  private async fetchTokenFromZoho(
    grantType: string,
    code: string | null,
    refreshToken: string | null
  ): Promise<void> {
    try {
      const formData = new URLSearchParams();
      formData.append("client_id", zohoConfig.clientId);
      formData.append("client_secret", zohoConfig.clientSecret);
      formData.append("grant_type", grantType);
      formData.append("redirect_uri", zohoConfig.redirectUri);

      if (grantType === "authorization_code" && code) {
        formData.append("code", code);
      } else if (grantType === "refresh_token" && refreshToken) {
        formData.append("refresh_token", refreshToken);
      }

      const tokenUrl = `${zohoConfig.authUrl}${zohoConfig.api.token}`;
      const response = await axios.post(tokenUrl, formData, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (!response.data) {
        throw new Error("Failed to retrieve access token");
      }

      const token: Partial<IZohoToken> = {
        access_token: response.data.access_token,
        refresh_token: response.data.refresh_token,
        token_type: response.data.token_type,
        expires_in: response.data.expires_in,
        brandId: "zoho",
        fetched_at: new Date(),
      } as IZohoToken;

      await ZohoToken.findOneAndUpdate({ brandId: "zoho" }, token, {
        upsert: true,
        new: true,
      });
    } catch (error) {
      console.error("Error fetching token from Zoho:", error);
      throw error;
    }
  }

  async getVendors(): Promise<any[]> {
    try {
      const contactsPath = zohoConfig.api.contacts
        .replace("%s", zohoConfig.organizationId)
        .replace("%s", zohoConfig.contactType);

      logger.info("=== ZOHO SYNC DEBUG ===");
      logger.info("Client ID being used:", zohoConfig.clientId);
      logger.info("Fetching vendors from Zoho API:", contactsPath);
      
      const response = await this.restClient.get(contactsPath);

      // Store raw vendor data in MongoDB
      await this.syncVendorsToDatabase(response.data.contacts);

      // Return raw data
      return response.data.contacts;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      logger.error("Error fetching vendors from Zoho:", errorMessage);

      // Add to sync queue for retry
      await this.syncQueueService.addToQueue(
        "vendor",
        "bulk_sync",
        "sync",
        null
      );

      // Create admin notification
      await this.notificationService.notifySyncFailure(
        "vendor",
        "bulk_sync",
        errorMessage,
        0,
        3
      );

      throw error;
    }
  }

  private validateDate(dateStr: string | undefined): Date {
    if (!dateStr) return new Date();
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  private async syncVendorsToDatabase(vendors: any[]): Promise<void> {
    try {
      const bulkOps = vendors.map((vendor) => ({
        updateOne: {
          filter: { contact_id: vendor.contact_id },
          update: {
            $set: {
              ...vendor, // Store all fields directly
              lastSyncedAt: new Date(),
              syncStatus: "success",
            },
          },
          upsert: true,
        },
      }));

      if (bulkOps.length > 0) {
        await Vendor.bulkWrite(bulkOps);
        logger.info(`Synced ${bulkOps.length} vendor records to database`);
      }
    } catch (error) {
      logger.error("Error syncing vendors to database:", error);
      throw error;
    }
  }

  async getVendorsFromDatabase(): Promise<any[]> {
    try {
      const vendors = await Vendor.find({}, { _id: false });
      return vendors; // Return the vendors directly instead of vendors.map((v) => v.raw_data)
    } catch (error) {
      logger.error("Error fetching vendors from database:", error);
      throw error;
    }
  }

  async handleWebhook(data: any): Promise<IVendor> {
    try {
      logger.info("Raw vendor webhook payload received:", {
        dataType: typeof data,
        keys: Object.keys(data || {}),
      });

      const vendorData = data?.contact;

      if (!vendorData || typeof vendorData !== "object") {
        throw new Error("Invalid vendor data format received");
      }

      if (!vendorData.contact_id) {
        logger.error("Missing contact ID in data");
        throw new Error("Contact ID is required");
      }

      const vendor = await Vendor.findOneAndUpdate(
        { contact_id: vendorData.contact_id },
        { ...vendorData, syncStatus: "success", lastSyncedAt: new Date() },
        { upsert: true, new: true }
      );

      logger.info(
        "Successfully processed vendor webhook:",
        vendor.contact_name
      );
      return vendor;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error occurred";
      logger.error("Error processing vendor webhook:", errorMessage);

      // Add to sync queue for retry
      const vendorData = data?.contact;
      if (vendorData?.contact_id) {
        await this.syncQueueService.addToQueue(
          "vendor",
          vendorData.contact_id,
          "update",
          vendorData
        );

        // Create admin notification
        await this.notificationService.notifySyncFailure(
          "vendor",
          vendorData.contact_id,
          errorMessage,
          0,
          3
        );
      }

      throw error;
    }
  }

  async getVendorsWithPagination(
    page: number = 1,
    limit: number = 10,
    search?: string
  ) {
    try {
      const skip = (page - 1) * limit;

      const searchQuery = search
        ? {
            $or: [
              { contact_name: { $regex: search, $options: "i" } },
              { company_name: { $regex: search, $options: "i" } },
              { "contact_persons.email": { $regex: search, $options: "i" } },
              { "contact_persons.phone": { $regex: search, $options: "i" } },
            ],
          }
        : {};

      const [vendors, total] = await Promise.all([
        Vendor.find(searchQuery)
          .sort({ created_time: -1 })
          .skip(skip)
          .limit(limit),
        Vendor.countDocuments(searchQuery),
      ]);

      const mappedData: Vendor[] = vendors.map((vendor) => {
        const primaryContact = vendor.contact_persons?.find(
          (contact: { is_primary_contact: boolean }) =>
            contact.is_primary_contact
        );

        return {
          id: vendor.id || vendor._id?.toString() || vendor.contact_id || "",
          contact_id: vendor.contact_id || "",
          vendorName: vendor.contact_name || "",
          companyName: vendor.company_name || "",
          email: primaryContact?.email || vendor.email || "",
          phone: primaryContact?.phone || vendor.phone || "",
          payables: vendor.outstanding_payable_amount || 0,
        };
      });

      return {
        data: mappedData,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      };
    } catch (error) {
      logger.error("Error fetching paginated vendors:", error);
      throw error;
    }
  }

  async getVendorByContactId(contactId: string): Promise<IVendor | null> {
    try {
      const vendor = await Vendor.findOne({ contact_id: contactId });
      return vendor;
    } catch (error) {
      logger.error("Error fetching vendor by contactId:", error);
      throw error;
    }
  }

  async getVendorDetailsById(vendorId: string): Promise<VendorDetailsResponse> {
    try {
      // Get vendor details
      const vendor = await Vendor.findById(vendorId);
      if (!vendor) {
        throw new Error("Vendor not found");
      }

      // Get primary contact
      const primaryContact = vendor.contact_persons?.find(
        (contact: { is_primary_contact: boolean }) => contact.is_primary_contact
      );

      // Get transactions
      const [bills, purchaseOrders, vendorCredits] = await Promise.all([
        Bill.find({ vendor_id: vendor.contact_id }),
        PurchaseOrder.find({ vendor_id: vendor.contact_id }),
        VendorCredit.find({ vendor_id: vendor.id }),
      ]);

      return {
        personalInfo: {
          firstName: vendor.first_name || "",
          lastName: vendor.last_name || "",
          companyName: vendor.company_name || "",
          displayName: vendor.contact_name || "",
          phone: primaryContact?.phone || vendor.phone || "",
          email: primaryContact?.email || vendor.email || "",
        },
        otherDetails: {
          msmeType: vendor.msme_type_formatted || vendor.msme_type || "",
          panNumber: vendor.pan_no || "",
          website: vendor.website || "",
        },
        bankDetails:
          vendor.bank_accounts?.map(
            (account: {
              account_holder_name: string;
              account_number: string;
              bank_name: string;
              ifsc_code: string;
            }) => ({
              accountHolderName: account.account_holder_name,
              accountNumber: account.account_number,
              bankName: account.bank_name,
              ifsc: account.ifsc_code,
            })
          ) || [],
        transactions: {
          bills: bills.map((bill) => ({
            date: bill.date || "",
            billNumber: bill.bill_number || "",
            orderNumber: bill.reference_number || "", // Using reference_number as order number
            paymentStatus: bill.payment_status || bill.status || "",
            amount: bill.total || 0,
            balanceDue: bill.balance || 0,
          })),
          purchaseOrders: purchaseOrders.map((po) => ({
            date: po.date || "",
            poNumber: po.purchaseorder_number || "",
            referenceNumber: po.reference_number || "",
            status: po.status_formatted || po.status || "",
            amount: po.total || 0,
          })),
          vendorCredits: vendorCredits.map((credit) => ({
            date: credit.date || "",
            creditNumber: credit.vendor_credit_number || "",
            referenceNumber: credit.reference_number || "",
            status: credit.status_formatted || credit.status || "",
            amount: credit.total || 0,
          })),
        },
      };
    } catch (error) {
      logger.error("Error fetching vendor details:", error);
      throw error;
    }
  }

  async getAllVendorsWithoutPagination(): Promise<Vendor[]> {
    try {
      const vendors = await Vendor.find().sort({ contact_name: 1 });

      return vendors.map((vendor) => {
        const primaryContact = vendor.contact_persons?.find(
          (contact: { is_primary_contact: boolean }) =>
            contact.is_primary_contact
        );

        return {
          id: vendor.id,
          vendorId: vendor.contact_id,
          vendorName: vendor.contact_name || "",
          companyName: vendor.company_name || "",
          email: primaryContact?.email || vendor.email || "",
          phone: primaryContact?.phone || vendor.phone || "",
          payables: vendor.outstanding_payable_amount || 0,
          contact_id: primaryContact?.id || "",
        };
      });
    } catch (error) {
      logger.error("Error fetching all vendors:", error);
      throw error;
    }
  }
}
