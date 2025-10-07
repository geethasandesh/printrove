import Merchant, { IMerchant } from "../models/merchantPanel.model";

export class MerchantService {
  static async create(data: Partial<IMerchant>): Promise<IMerchant> {
    return Merchant.create(data);
  }

  static async getAll(
    page: number = 1,
    limit: number = 10,
    search?: string
  ): Promise<{
    data: IMerchant[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const skip = (page - 1) * limit;
    const searchQuery = search
      ? {
          $or: [
            { "profile.full_name": { $regex: search, $options: "i" } },
            { "profile.email": { $regex: search, $options: "i" } },
            { "profile.store_name": { $regex: search, $options: "i" } },
          ],
        }
      : {};

    const [merchants, total] = await Promise.all([
      Merchant.find(searchQuery).skip(skip).limit(limit),
      Merchant.countDocuments(searchQuery),
    ]);

    return {
      data: merchants,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  static async getById(id: string): Promise<IMerchant | null> {
    return Merchant.findById(id);
  }

  static async update(
    id: string,
    data: Partial<IMerchant>
  ): Promise<IMerchant | null> {
    return Merchant.findByIdAndUpdate(id, data, { new: true });
  }

  static async delete(id: string): Promise<boolean> {
    const result = await Merchant.findByIdAndDelete(id);
    return !!result;
  }

  static async getBalanceByMerchantId(merchant_id: string): Promise<number> {
  const merchant = await Merchant.findById(merchant_id).select("balance_amount").lean();
  if (!merchant) throw new Error("Merchant not found");
  return merchant.balance_amount;
}
}
