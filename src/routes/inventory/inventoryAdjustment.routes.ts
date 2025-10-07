import { Router } from "express";
import { InventoryController } from "../../controllers/inventory/inventory.controller";

const inventoryRoutes = Router();
const inventoryController = new InventoryController();

// Get all available bins
inventoryRoutes.get("/bins", inventoryController.getAllBins);

// Get stock entries for selected bins
inventoryRoutes.get("/stock", inventoryController.getStockByBins);

// Adjust stock quantities
inventoryRoutes.post("/adjust", inventoryController.adjustStock);

// Get random stock entries for cycle count
inventoryRoutes.get("/cycle-count", inventoryController.getCycleCountSamples);

// Confirm cycle count adjustments
inventoryRoutes.post(
  "/cycle-count/confirm",
  inventoryController.confirmCycleCount
);

// Get adjustment history
inventoryRoutes.get("/", inventoryController.getAdjustmentHistory);

export default inventoryRoutes;
