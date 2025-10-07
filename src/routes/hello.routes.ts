import { Router } from "express";
import { sayHello } from "../controllers/hello.controller";

const router = Router();

/**
 * @swagger
 * /hello:
 *   get:
 *     summary: Returns a hello message
 *     responses:
 *       200:
 *         description: Success
 */

router.get("/", sayHello);

export default router;
