import crypto from "crypto";

const algorithm = "AES-256-GCM";
const key = crypto
  .createHash("sha256")
  .update(process.env.ENCRYPTION_SECRET || "default_secret")
  .digest();
const iv = Buffer.alloc(16, 0); // Initialization vector (set to 0s for simplicity)

/**
 * Encrypts a string using AES-256-CBC
 */
export const encrypt = (text: string): string => {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return iv.toString("hex") + ":" + encrypted.toString("hex"); // Store IV with ciphertext
};

/**
 * Decrypts a string using AES-256-CBC
 */
export const decrypt = (data: string): string => {
  const [ivHex, encryptedHex] = data.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const encrypted = Buffer.from(encryptedHex, "hex");
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
};