import { Request, Response } from "express";
import { SettingsService } from "../services/settings.service";
import mongoose from "mongoose";

export class SettingsController {
  private settingsService = new SettingsService();

  patchMerchantSettings = async (req: Request, res: Response): Promise<void> => {
    try {
      const merchantId = req.query.merchantId as string;
      const settings_type = req.query.settings_type as string;

      if (!merchantId || !settings_type) {
        res.status(400).json({ message: "merchantId and settings_type are required" });
        return;
      }

      // Validate merchantId format
      if (!mongoose.Types.ObjectId.isValid(merchantId)) {
        res.status(400).json({ message: "Invalid merchantId format" });
        return;
      }

      const updatedMerchant = await this.settingsService.updateMerchantSettings(
        merchantId,
        settings_type,
        req.body
      );

      if (!updatedMerchant) {
        res.status(404).json({ message: "Merchant not found" });
        return;
      }

      res.status(200).json({ success: true, data: updatedMerchant });
    } catch (error) {
      res.status(500).json({ message: "Failed to update merchant settings", error });
    }
  };
}
