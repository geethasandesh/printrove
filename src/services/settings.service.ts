import MerchantModel from "../models/merchantPanel.model";
import { logger } from "../winston";
import mongoose from "mongoose";

export class SettingsService {
  async updateMerchantSettings(merchantId: string, settings_type: string, data: any) {
    try {
      // Validate merchantId format
      if (!mongoose.Types.ObjectId.isValid(merchantId)) {
        throw new Error("Invalid merchantId format");
      }

      let update: any = {};
      switch (settings_type) {
        case "profile":
          update["profile"] = data.profile;
          break;
        case "business_and_banking_info":
          update["business_and_banking_info"] = data.business_and_banking_info;
          break;
        case "courier":
          update["courier"] = data.courier;
          break;
        case "notification":
          update["notification"] = data.notification;
          break;
        default:
          throw new Error("Invalid settings_type");
      }

      const updatedMerchant = await MerchantModel.findByIdAndUpdate(
        merchantId,
        { $set: update },
        { new: true }
      );

      return updatedMerchant;
    } catch (error) {
      logger.error("Error updating merchant settings:", error);
      throw error;
    }
  }
}
