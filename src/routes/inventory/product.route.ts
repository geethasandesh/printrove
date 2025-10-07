import { Router } from "express";
import { ProductController } from "../../controllers/product.controller";

const router = Router();
const productController = new ProductController();

router.post("/", productController.createProduct);
router.get("/variants", productController.getProductVariants);
router.put("/:id", productController.updateProduct);
router.post("/:productId/zoho/sync", productController.syncProductToZoho);

router.get("/", productController.getProducts);
router.get("/variants", productController.getProductVariants);
router.get("/all", productController.getAllProducts);
router.get("/:id", productController.getProductById);
router.patch("/:id", productController.updateProductImages);
router.post("/delete", productController.deleteProducts);

export default router;
