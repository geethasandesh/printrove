import express from "express";
import printConfigRoutes from "./printconfig.route";
import binRoutes from "./bin.route";
import collectionRoutes from "./collection.routes";
import productRoutes from "../inventory/product.route";
import inventoryAdjustmentRoutes from "../inventory/inventoryAdjustment.routes";
import productItemRoutes from "../inventory/productItem.route";

const router = express.Router();

router.use("/print-configs", printConfigRoutes);
router.use("/bins", binRoutes);
router.use("/collections", collectionRoutes);
router.use("/products", productRoutes);
router.use("/adjustments", inventoryAdjustmentRoutes);
router.use("/items", productItemRoutes);

export default router;
