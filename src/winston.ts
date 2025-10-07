import { Request, Response, NextFunction } from "express";
import winston, { format, transports } from "winston";

/**
 * Application-wide Winston logger instance.
 */
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: format.combine(
    format.timestamp(),
    format.errors({ stack: true }),
    format.json()
  ),
  transports: [
    new transports.Console(),
    // Add File or other transports here as needed
  ],
});

/**
 * Express middleware to attach the logger to each request
 * and log basic request information.
 */
export function myAppLoggerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Attach logger to the request object
  (req as any).logger = logger;

  // Log incoming request
  logger.info("Incoming request", {
    method: req.method,
    url: req.originalUrl,
    params: req.params,
    query: req.query,
  });

  next();
}
