import ZohoToken from "../models/ZohoToken.model";
import { ZohoAuthStrategy } from "../strategies/auth/ZohoAuthStrategy";

export async function getValidZohoToken(brandId: string): Promise<string> {
  const token = await ZohoToken.findOne({ brandId });

  if (!token) throw new Error("Zoho token not found");

  const isExpired =
    Date.now() > new Date(token.fetched_at).getTime() + token.expires_in * 1000;

  if (isExpired) {
    const strategy = new ZohoAuthStrategy();
    return await strategy.refreshToken();
  }

  return token.access_token;
}
