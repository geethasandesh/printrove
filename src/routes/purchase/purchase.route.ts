import express from "express";
import vendorRoutes from "./vendor.route";
import purchaseRoutes from "./po.route";
import billRoutes from "./bill.route";
import vendorCreditRoutes from "./vendor-credit.route";
import receiveRoutes from "./receive.route";
import productRoutes from "./productItem.route";
import { ReplenishmentController } from "../../controllers/replenishment.controller";

const router = express.Router();

router.use("/vendor", vendorRoutes);
router.use("/po", purchaseRoutes);
router.use("/bills", billRoutes);
// Replenishment aggregated endpoint
const replenishmentController = new ReplenishmentController();
router.post("/replenishment/rows", replenishmentController.getRows);

router.use("/vendorcredit", vendorCreditRoutes);
router.use("/receive", receiveRoutes);
router.use("/product", productRoutes);

export default router;
