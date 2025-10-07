import axios from "axios";
import { logger } from "../winston";
import dotenv from "dotenv";

dotenv.config();

export class PragmaService {
  private apiKey: string;
  private baseUrl: string;

  constructor() {
    this.apiKey = process.env.PRAGMA_API_KEY || "";
    this.baseUrl = process.env.PRAGMA_BASE_URL || "https://logisy.tech";

    if (!this.apiKey) {
      logger.warn("PRAGMA_API_KEY not configured in environment variables");
    }
  }

  /**
   * Create an order in Pragma system after QC completion
   * @param orderData Order data to send to Pragma
   * @returns Response from Pragma API
   */
  async createOrder(orderData: any) {
    try {
      logger.info(`Creating order in Pragma for order ID: ${orderData.id}`);

      // Pre-validate key required fields before sending
      this.validatePragmaPayload(orderData);

      const response = await axios({
        method: "POST",
        url: `${this.baseUrl}/api/stores/order/create/`,
        headers: {
          "X-API-Key": this.apiKey,
          "Content-Type": "application/json",
        },
        data: orderData,
      });

      logger.info(
        `Successfully created order in Pragma for order ID: ${orderData.id}`
      );

      return {
        success: true,
        data: response.data,
      };
    } catch (error: any) {
      // Enhanced error handling
      if (error.response) {
        logger.error("Pragma API error response:", {
          status: error.response.status,
          data: error.response.data,
        });
      } else {
        logger.error("Error creating order in Pragma:", error.message);
      }

      throw new Error(`Failed to create order in Pragma: ${error.message}`);
    }
  }

  // Add a validation helper method
  private validatePragmaPayload(orderData: any) {
    // Check for required fields with meaningful error messages
    const requiredFields = [
      "first_name",
      "last_name",
      "email",
      "phone",
      "order_status_url",
      "source_name",
    ];

    const missingFields = requiredFields.filter((field) => !orderData[field]);
    if (missingFields.length > 0) {
      logger.warn(
        `Missing required fields in Pragma payload: ${missingFields.join(", ")}`
      );
    }

    // Check address fields
    if (orderData.shipping_address) {
      const addressFields = ["address1", "zip", "phone"];
      const missingAddressFields = addressFields.filter(
        (field) => !orderData.shipping_address[field]
      );

      if (missingAddressFields.length > 0) {
        logger.warn(
          `Missing required shipping address fields: ${missingAddressFields.join(
            ", "
          )}`
        );
      }

      // Validate zip code length
      if (
        orderData.shipping_address.zip &&
        orderData.shipping_address.zip.length < 6
      ) {
        logger.warn(
          `Shipping zip code too short: ${orderData.shipping_address.zip}`
        );
      }
    }

    // Similar check for billing address
    if (orderData.billing_address) {
      const addressFields = ["address1", "zip", "phone"];
      const missingAddressFields = addressFields.filter(
        (field) => !orderData.billing_address[field]
      );

      if (missingAddressFields.length > 0) {
        logger.warn(
          `Missing required billing address fields: ${missingAddressFields.join(
            ", "
          )}`
        );
      }

      // Validate zip code length
      if (
        orderData.billing_address.zip &&
        orderData.billing_address.zip.length < 6
      ) {
        logger.warn(
          `Billing zip code too short: ${orderData.billing_address.zip}`
        );
      }
    }

    // This doesn't throw errors, just logs warnings to help with debugging
  }
}

export const pragmaService = new PragmaService();
