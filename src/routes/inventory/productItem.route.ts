import { Router } from "express";
import { ProductItemController } from "../../controllers/productItem.controller";

const router = Router();
const productItemController = new ProductItemController();

router.get("/", productItemController.getAllProductItems);
router.get("/item/:itemId", productItemController.getProductItemByItemId);
router.get("/:id", productItemController.getProductItemById);

export default router;
