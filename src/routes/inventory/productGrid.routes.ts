import { Router } from "express";
import { ProductGridController } from "../../controllers/inventory/productGrid.Controller";

const router = Router();

router.get("/", ProductGridController.getAll);
router.get("/:id", ProductGridController.getById);
router.post("/", ProductGridController.create);
router.put("/:id", ProductGridController.update);
router.delete("/:id", ProductGridController.delete);

export default router;
