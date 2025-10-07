import crypto from "crypto";

export function isValidHmac(query: any, secret: string): boolean {
  const { hmac, signature, ...rest } = query;

  const message = Object.keys(rest)
    .sort()
    .map((key) => `${key}=${rest[key]}`)
    .join("&");

  const generatedHmac = crypto
    .createHmac("sha256", secret)
    .update(message)
    .digest("hex");

  return generatedHmac === hmac;
}
