import { GetObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../config/s3.config";
import s3Config from "../config/s3.config";
import JSZip from "jszip";
import { Readable } from "stream";
import Order from "../models/orders.model";
import { logger } from "../winston";
import path from "path";
import stream from "stream";
import { promisify } from "util";

export class DownloadService {
  /**
   * Download branding images for multiple orders as a zip file
   * @param orderIds Array of order IDs
   * @returns Buffer containing zip file of images
   */
  async downloadBrandingImages(orderIds: string[]): Promise<Buffer> {
    try {
      logger.info(
        `Downloading branding images for orders: ${orderIds.join(", ")}`
      );

      if (!orderIds || orderIds.length === 0) {
        throw new Error("No order IDs provided");
      }

      // Find orders with the given IDs
      const orders = await Order.find({
        _id: { $in: orderIds },
        isDeleted: false,
      }).lean();

      if (!orders || orders.length === 0) {
        throw new Error("No orders found with the provided IDs");
      }

      // Create a new zip file
      const zip = new JSZip();

      // Track all download promises
      const downloadPromises: Promise<void>[] = [];

      // Process each order
      for (const order of orders) {
        // Create folder for each order
        const orderFolder = zip.folder(`order-${order.orderId}`);
        if (!orderFolder) continue;

        // Process order-level branding images if available
        if (order.brandingImages && order.brandingImages.length > 0) {
          for (let i = 0; i < order.brandingImages.length; i++) {
            const imageUrl = order.brandingImages[i];
            if (!imageUrl) continue;

            const promise = this.downloadAndAddToZip(
              imageUrl,
              orderFolder,
              `order_branding_${i + 1}${this.getExtensionFromUrl(imageUrl)}`
            );
            downloadPromises.push(promise);
          }
        }

        // Process product-level branding images
        if (order.products && order.products.length > 0) {
          const productsFolder = orderFolder.folder("products");
          if (!productsFolder) continue;

          for (let i = 0; i < order.products.length; i++) {
            const product = order.products[i];
            if (product.brandingImageUrl) {
              const imageUrl = product.brandingImageUrl;
              const promise = this.downloadAndAddToZip(
                imageUrl,
                productsFolder,
                `product_${i + 1}_${
                  product.sku || ""
                }${this.getExtensionFromUrl(imageUrl)}`
              );
              downloadPromises.push(promise);
            }
          }
        }
      }

      // Wait for all downloads to complete
      await Promise.all(downloadPromises);

      // Generate the zip file
      logger.info("All images downloaded, generating zip file");
      return await zip.generateAsync({ type: "nodebuffer" });
    } catch (error) {
      logger.error("Error downloading branding images:", error);
      throw error;
    }
  }

  /**
   * Download file from S3 and add to zip
   * @param s3Url S3 URL of the file
   * @param zipFolder JSZip folder to add the file to
   * @param filename Filename to use in the zip
   */
  private async downloadAndAddToZip(
    s3Url: string,
    zipFolder: JSZip,
    filename: string
  ): Promise<void> {
    try {
      // Extract the key from the URL
      const key = this.getS3KeyFromUrl(s3Url);
      if (!key) {
        logger.warn(`Invalid S3 URL format: ${s3Url}`);
        return;
      }

      // Get the file from S3
      const command = new GetObjectCommand({
        Bucket: s3Config.bucketName,
        Key: key,
      });

      const response = await s3Client.send(command);

      // Convert S3 response body to buffer
      let buffer: Buffer;
      if (response.Body instanceof Buffer) {
        buffer = response.Body;
      } else if (response.Body instanceof Uint8Array) {
        buffer = Buffer.from(response.Body);
      } else if (response.Body instanceof Readable) {
        const chunks: Buffer[] = [];
        for await (const chunk of response.Body) {
          chunks.push(Buffer.from(chunk));
        }
        buffer = Buffer.concat(chunks);
      } else if (typeof (response.Body as any)?.getReader === "function") {
        // Handle web streams (for environments like AWS SDK v3 in ESM)
        const nodeStream = Readable.fromWeb(response.Body as any);
        const chunks: Buffer[] = [];
        for await (const chunk of nodeStream) {
          chunks.push(Buffer.from(chunk));
        }
        buffer = Buffer.concat(chunks);
      } else {
        throw new Error("Unsupported response body type");
      }

      // Add file to zip
      zipFolder.file(filename, buffer);
      logger.info(`Added ${filename} to zip from ${s3Url}`);
    } catch (error) {
      logger.error(`Error downloading file from ${s3Url}:`, error);
      // Continue with other files even if one fails
    }
  }

  /**
   * Extract S3 key from full S3 URL
   * @param url S3 URL
   * @returns S3 key
   */
  private getS3KeyFromUrl(url: string): string | null {
    try {
      // Handle various URL formats
      // AWS S3 URLs can have different formats:
      // 1. https://bucket-name.s3.region.amazonaws.com/key/to/file
      // 2. https://s3.region.amazonaws.com/bucket-name/key/to/file

      const urlObj = new URL(url);

      if (urlObj.hostname.includes("s3.amazonaws.com")) {
        // Format: https://s3.region.amazonaws.com/bucket-name/key/to/file
        // The path starts with a slash followed by bucket name
        const pathParts = urlObj.pathname.split("/").filter((part) => part);
        if (pathParts.length > 1) {
          return pathParts.slice(1).join("/");
        }
      } else if (urlObj.hostname.includes(s3Config.bucketName)) {
        // Format: https://bucket-name.s3.region.amazonaws.com/key/to/file
        // The path directly contains the key
        return urlObj.pathname.startsWith("/")
          ? urlObj.pathname.substring(1)
          : urlObj.pathname;
      }

      // If we can't parse the URL, return the entire pathname as a fallback
      return urlObj.pathname.startsWith("/")
        ? urlObj.pathname.substring(1)
        : urlObj.pathname;
    } catch (error) {
      logger.error("Error parsing S3 URL:", error);
      return null;
    }
  }

  /**
   * Get file extension from URL
   * @param url File URL
   * @returns File extension with dot
   */
  private getExtensionFromUrl(url: string): string {
    try {
      const parsedUrl = new URL(url);
      const pathname = parsedUrl.pathname;
      const extension = path.extname(pathname);
      return extension || ".jpg"; // Default to .jpg if no extension found
    } catch {
      return ".jpg"; // Default extension
    }
  }
}

export const downloadService = new DownloadService();
