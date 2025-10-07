// src/middleware/upload.middleware.ts
import multer from "multer";

// Store file in memory (not on disk)
const storage = multer.memoryStorage();

// Set file size/content length limit (e.g., 10MB)
export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});
