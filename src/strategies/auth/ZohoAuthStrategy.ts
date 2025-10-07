import axios from "axios";
import { IAuthStrategy } from "./IAuthStrategy";
import ZohoToken from "../../models/ZohoToken.model";

export class ZohoAuthStrategy implements IAuthStrategy {
  async exchangeCode(code: string): Promise<any> {
    const clientId = process.env.ZOHO_CLIENT_ID!;
    const clientSecret = process.env.ZOHO_CLIENT_SECRET!;
    const redirectUri = process.env.ZOHO_REDIRECT_URI!;

    const url = `https://accounts.zoho.in/oauth/v2/token`;

    const params = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    try {
      const response = await axios.post(url, params.toString(), {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
      const data = response.data;

      const brandId = "zoho";

      await ZohoToken.findOneAndUpdate(
        { brandId },
        {
          ...data,
          brandId,
          fetched_at: new Date(),
        },
        { upsert: true }
      );

      return data;
    } catch (error: any) {
      console.error(
        "Zoho token exchange failed:",
        error?.response?.data || error.message
      );
      throw error;
    }
  }

  async refreshToken(): Promise<string> {
    const brandId = "zoho";
    const tokenRecord = await ZohoToken.findOne({ brandId });

    if (!tokenRecord) throw new Error("No refresh token found for brand");

    const clientId = process.env.ZOHO_CLIENT_ID!;
    const clientSecret = process.env.ZOHO_CLIENT_SECRET!;
    const refreshUrl = "https://accounts.zoho.in/oauth/v2/token";

    const params = new URLSearchParams({
      refresh_token: tokenRecord.refresh_token,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    });

    const response = await axios.post(refreshUrl, params.toString(), {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });

    const newData = response.data;

    await ZohoToken.findOneAndUpdate(
      { brandId },
      {
        ...newData,
        fetched_at: new Date(),
      }
    );

    return newData.access_token;
  }
}
