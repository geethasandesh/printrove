import {
  PutObjectCommand,
  GetObjectCommand,
  CopyObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { s3Client } from "../config/s3.config";
import s3Config from "../config/s3.config";
import { v4 as uuidv4 } from "uuid";

export class S3Service {
  /**
   * Upload file to S3
   * @param file Express.Multer.File object
   * @returns Promise with the file key
   */
  async uploadFile(file: Express.Multer.File): Promise<string> {
    try {
      const key = `uploads/${uuidv4()}-${file.originalname}`;

      const command = new PutObjectCommand({
        Bucket: s3Config.bucketName,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      });

      await s3Client.send(command);
      console.log(`File uploaded successfully to S3: ${key}`);

      return key;
    } catch (error) {
      console.error("Error uploading file to S3:", error);
      throw error;
    }
  }

  /**
   * Generate pre-signed URL for S3 object
   * @param filePath File path in S3
   * @returns Promise with pre-signed URL
   */
  async generatePreSignedUrl(filePath: string): Promise<string | null> {
    try {
      if (!filePath) {
        return null;
      }

      const command = new GetObjectCommand({
        Bucket: s3Config.bucketName,
        Key: filePath,
      });

      // Generate URL that expires in 1 hour
      const signedUrl = await getSignedUrl(s3Client, command, {
        expiresIn: 3600,
      });

      console.log(`Generated pre-signed URL for: ${filePath}`);
      return signedUrl;
    } catch (error) {
      console.error("Error generating pre-signed URL:", error);
      throw error;
    }
  }

  /**
   * Move file from temp location to permanent location
   * @param sourceUrl Original S3 URL of the file
   * @returns Promise with new file key, URL, and signed URL
   */
  async moveFileFromTemp(
    sourceUrl: string
  ): Promise<{ key: string; url: string; signedUrl: string }> {
    try {
      // Extract the key from the full URL
      const urlParts = new URL(sourceUrl);
      const sourceKey = urlParts.pathname.substring(1); // Remove leading slash

      // Determine the target folder based on the source path
      let targetFolder = "thumbnails";
      if (sourceKey.includes("/mockups/")) {
        targetFolder = "mockups";
      } else if (sourceKey.includes("/variants/")) {
        targetFolder = "variants";
      } else if (sourceKey.includes("/gridlines/")) {
        targetFolder = "gridlines";
      }

      // Generate new filename while preserving the original extension
      const fileName = sourceKey.split("/").pop() || "";
      const fileExtension = fileName.includes(".")
        ? `.${fileName.split(".").pop()}`
        : "";
      const newFileName = `${uuidv4()}${fileExtension}`;

      // Construct the new key
      const targetKey = `${targetFolder}/${newFileName}`;

      // Copy the object to the new location
      const copyCommand = new CopyObjectCommand({
        Bucket: s3Config.bucketName,
        CopySource: `${s3Config.bucketName}/${sourceKey}`,
        Key: targetKey,
      });

      await s3Client.send(copyCommand);

      // Delete the original file from temp
      const deleteCommand = new DeleteObjectCommand({
        Bucket: s3Config.bucketName,
        Key: sourceKey,
      });

      await s3Client.send(deleteCommand);

      // Construct the new URL
      const newUrl = `https://${s3Config.bucketName}.s3.${s3Config.region}.amazonaws.com/${targetKey}`;

      console.log(`File moved successfully: ${sourceKey} → ${targetKey}`);

      return {
        key: targetKey,
        url: newUrl,
        signedUrl: (await this.generatePreSignedUrl(targetKey)) ?? "",
      };
    } catch (error) {
      console.error("Error moving file from temp:", error);
      throw error;
    }
  }
}

export const s3Service = new S3Service();
