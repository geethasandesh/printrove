import StoreCreditModel from "../models/storecredits.model";
import SCBillingInfoModel from "../models/sc_billing_info.model";
import MerchantModel from "../models/merchantPanel.model";
import { logger } from "../winston";
import mongoose from "mongoose";
import crypto from "crypto";

export class StoreCreditsService {
  async createStoreCredit(data: any) {
    try {
      // Hardcoded merchant_id
      const merchant_id = new mongoose.Types.ObjectId(
        "68524a377f9d132df3527ceb"
      );

      // Generate unique 4-digit bill_number using crypto for secure random number
      let bill_number: string;
      let isUnique = false;
      do {
        bill_number = crypto.randomInt(1000, 10000).toString(); // 4-digit secure random number
        const exists = await StoreCreditModel.exists({ bill_number });
        if (!exists) isUnique = true;
      } while (!isUnique);

      // Extract billing info fields (with updated card fields)
      const {
        full_name,
        phone_number,
        address_line_1,
        country,
        landmark,
        state,
        pincode,
        city,
        card_name,
        card_number,
        expiry_date,
        cvv,
        // StoreCredit fields
        bill_type,
        payment_status = "Paid", // Defaulting to "Paid"
        amount,
      } = data;

      // Create billing info entry with updated card fields
      const billingInfo = await SCBillingInfoModel.create({
        full_name,
        phone_number,
        address_line_1,
        country,
        landmark,
        state,
        pincode,
        city,
        merchant_id,
        card_name,
        card_number,
        expiry_date,
        cvv,
      });

      // Create store credit entry with reference to billing info
      const storeCredit = await StoreCreditModel.create({
        bill_number,
        bill_type,
        payment_status,
        amount,
        merchant_id,
        sc_billing_info_id: billingInfo._id,
      });

      // Update merchant's balance_amount
      await MerchantModel.findByIdAndUpdate(
        merchant_id,
        { $inc: { balance_amount: amount } },
        { new: true }
      );

      return storeCredit;
    } catch (error) {
      logger.error("Error creating store credit:", error);
      throw error;
    }
  }

  async getAllStoreCredits(page: number = 1, limit: number = 10) {
    try {
      const skip = (page - 1) * limit;
      const [storeCredits, total] = await Promise.all([
        StoreCreditModel.find(
          {},
          "createdAt bill_number bill_type payment_status amount merchant_id"
        )
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        StoreCreditModel.countDocuments(),
      ]);

      // Fetch merchant balance_amount (assuming all store credits are for the same merchant)
      let balance_amount = 0;
      if (storeCredits.length > 0 && storeCredits[0].merchant_id) {
        const merchant = await MerchantModel.findById(
          storeCredits[0].merchant_id,
          "balance_amount"
        ).lean();
        balance_amount = merchant?.balance_amount || 0;
      }

      return {
        data: storeCredits,
        total,
        page,
        limit,
        balance_amount,
      };
    } catch (error) {
      logger.error("Error fetching store credits:", error);
      throw error;
    }
  }

  async validateAndDeductCredit(merchant_id: string, order_value: number) {
    const merchant = await MerchantModel.findById(merchant_id).lean();
    const currentBalance = merchant?.balance_amount || 0;

    if (currentBalance < order_value) {
      throw new Error("Insufficient balance. Please recharge your account.");
    }

    // Deduct balance
    await MerchantModel.findByIdAndUpdate(
      merchant_id,
      { $inc: { balance_amount: -order_value } },
      { new: true }
    );

    return {
      previous_balance: currentBalance,
      deducted: order_value,
      new_balance: currentBalance - order_value,
    };
  }
}

/*
Example request body for POST /api/store-credits

{
  "bill_number": "BILL123",
  "bill_type": "Credit",
  "payment_status": "Paid",
  "amount": 5000,
  "merchant_id": "60f7c2b8e1b1c8a1b8e1b1c8",
  "full_name": "John Doe",
  "phone_number": "9876543210",
  "address_line_1": "123 Main St",
  "country": "India",
  "landmark": "Near Park",
  "state": "Karnataka",
  "pincode": "560001",
  "city": "Bangalore",
  "card_name": "John Doe",
  "card_number": "4111111111111111",
  "expiry_date": "12/26",
  "cvv": "123"
}
*/
