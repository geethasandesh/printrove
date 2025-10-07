import app from "./app";
import dotenv from "dotenv";
import { SyncRetryService } from "./services/syncRetry.service";
import { logger } from "./winston";

dotenv.config();

const PORT = process.env.PORT || 5001;

// Initialize sync retry service
const syncRetryService = new SyncRetryService();

app.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
  
  // Start periodic sync processor (runs every 5 minutes)
  syncRetryService.startPeriodicProcessor(5);
  logger.info("Sync retry processor initialized");
  
  // Schedule daily cleanup (runs at 2 AM)
  const scheduleCleanup = () => {
    const now = new Date();
    const next2AM = new Date(now);
    next2AM.setHours(26, 0, 0, 0); // Set to 2 AM tomorrow
    
    const timeUntil2AM = next2AM.getTime() - now.getTime();
    
    setTimeout(() => {
      syncRetryService.performCleanup();
      // Schedule next cleanup
      setInterval(() => {
        syncRetryService.performCleanup();
      }, 24 * 60 * 60 * 1000); // Every 24 hours
    }, timeUntil2AM);
  };
  
  scheduleCleanup();
  logger.info("Daily cleanup scheduled for 2 AM");
});
