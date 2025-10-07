import { S3Client } from "@aws-sdk/client-s3";
import { S3ConfigurationType } from "../types/s3.types";
import dotenv from "dotenv";

dotenv.config();

const s3Config: S3ConfigurationType = {
  region: process.env.AWS_REGION!,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
  bucketName: process.env.AWS_S3_BUCKET_NAME!,
};

// Validate required environment variables
const requiredEnvVars = [
  "AWS_REGION",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_S3_BUCKET_NAME",
];

requiredEnvVars.forEach((envVar) => {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
});

export const s3Client = new S3Client({
  region: s3Config.region,
  credentials: s3Config.credentials,
});

export default s3Config;
