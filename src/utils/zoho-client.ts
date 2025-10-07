import axios, { AxiosInstance, AxiosError } from "axios";
import ZohoToken, { IZohoToken } from "../models/ZohoToken.model";
import { zohoConfig } from "../config/zoho.config";
import { logger } from "../winston";

export class ZohoClient {
  private static instance: ZohoClient;
  private readonly restClient: AxiosInstance;

  private constructor() {
    this.restClient = axios.create({
      baseURL: zohoConfig.booksUrl,
      headers: {
        "Content-Type": "application/json",
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    this.restClient.interceptors.request.use(
      async (config) => {
        try {
          const token = await this.getValidToken();
          if (token) {
            logger.debug(
              `Setting Authorization header for request to ${config.url}`
            );
            config.headers.Authorization = `Bearer ${token.access_token}`;
          }
          return config;
        } catch (error) {
          logger.error(`Request interceptor error: ${(error as any).message}`, {
            endpoint: config.url,
            method: config.method,
            error: this.formatError(error),
          });
          return Promise.reject(error);
        }
      },
      (error) => {
        logger.error(`Request interceptor rejection: ${error.message}`, {
          error: this.formatError(error),
        });
        return Promise.reject(error);
      }
    );

    // Add response interceptor to log API errors
    this.restClient.interceptors.response.use(
      (response) => {
        logger.debug(`Received response from ${response.config.url}`, {
          status: response.status,
        });
        return response;
      },
      (error) => {
        this.logAxiosError(error);
        return Promise.reject(error);
      }
    );
  }

  private formatError(error: any): object {
    if (error instanceof Error) {
      return {
        name: error.name,
        message: error.message,
        stack: error.stack,
      };
    }
    return { error: String(error) };
  }

  private logAxiosError(error: AxiosError): void {
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      logger.error(`API error response: ${error.message}`, {
        url: error.config?.url,
        status: error.response.status,
        statusText: error.response.statusText,
        data: error.response.data,
        headers: error.config?.headers,
      });
    } else if (error.request) {
      // The request was made but no response was received
      logger.error(`API no response error: ${error.message}`, {
        url: error.config?.url,
        request: error.request,
        headers: error.config?.headers,
      });
    } else {
      // Something happened in setting up the request
      logger.error(`API request setup error: ${error.message}`, {
        url: error.config?.url,
        error: this.formatError(error),
      });
    }
  }

  private async getValidToken(): Promise<any> {
    try {
      const token = await ZohoToken.findOne({ brandId: "zoho" });
      if (!token) {
        logger.error("No Zoho token found in database");
        throw new Error("No token found");
      }

      const expirationTime = new Date(
        token.fetched_at.getTime() + token.expires_in * 1000 - 300000
      );

      if (new Date() > expirationTime) {
        logger.info("Token expired, refreshing access token");
        await this.refreshAccessToken(token.refresh_token);
        const newToken = await ZohoToken.findOne({ brandId: "zoho" });
        if (!newToken) {
          logger.error("Failed to retrieve refreshed token from database");
          throw new Error("Token refresh failed");
        }
        return newToken;
      }

      return token;
    } catch (error) {
      logger.error(
        `Error getting valid Zoho token: ${(error as any).message}`,
        {
          error: this.formatError(error),
        }
      );
      throw error;
    }
  }

  private async refreshAccessToken(refreshToken: string): Promise<void> {
    try {
      logger.info("Attempting to refresh Zoho access token");

      const formData = new URLSearchParams();
      formData.append("client_id", zohoConfig.clientId);
      formData.append("client_secret", zohoConfig.clientSecret);
      formData.append("refresh_token", refreshToken);
      formData.append("grant_type", "refresh_token");

      logger.debug(
        `Refreshing token using endpoint: ${zohoConfig.authUrl}/token`
      );

      const response = await axios.post(
        `${zohoConfig.authUrl}/token`,
        formData,
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
        }
      );

      if (!response.data) {
        logger.error("No data received from Zoho token endpoint");
        throw new Error("No data received from token endpoint");
      }

      logger.info("Successfully refreshed Zoho access token");

      await ZohoToken.findOneAndUpdate(
        { brandId: "zoho" },
        {
          access_token: response.data.access_token,
          expires_in: response.data.expires_in,
          fetched_at: new Date(),
        },
        { new: true }
      );

      logger.info("Updated Zoho token in database");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        logger.error(
          `Failed to refresh Zoho token: ${
            (error as any).message ?? "Unknown error"
          }`,
          {
            url: `${zohoConfig.authUrl}/token`,
            status: (error as any).response?.status,
            statusText: (error as any).response?.statusText,
            data: (error as any).response?.data,
          }
        );
      } else {
        logger.error(
          `Failed to refresh Zoho token: ${
            (error as Error).message ?? "Unknown error"
          }`,
          {
            error: this.formatError(error),
          }
        );
      }
      throw error;
    }
  }

  public static getInstance(): ZohoClient {
    if (!ZohoClient.instance) {
      ZohoClient.instance = new ZohoClient();
    }
    return ZohoClient.instance;
  }

  public getClient(): AxiosInstance {
    return this.restClient;
  }

  /**
   * Make a request with customized error handling and logging
   * @param method - HTTP method
   * @param url - Endpoint URL
   * @param data - Request payload
   * @param options - Additional axios options
   * @returns Promise with response data
   */
  public async request(
    method: string,
    url: string,
    data?: any,
    options?: any
  ): Promise<any> {
    try {
      logger.info(`Making ${method} request to Zoho API: ${url}`);

      const response = await this.restClient({
        method,
        url,
        data,
        ...options,
      });

      logger.info(`Successful response from ${url}`);
      logger.debug(`Response data from ${url}:`, {
        status: response.status,
        data: response.data,
      });

      return response.data;
    } catch (error) {
      logger.error(
        `Error in Zoho API request to ${url}: ${(error as any).message}`,
        {
          method,
          url,
          error: this.formatError(error),
        }
      );
      throw error;
    }
  }
}
