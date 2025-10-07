import express from "express";
import morgan from "morgan";
import cors from "cors";
import routes from "./routes";
import swaggerUi from "swagger-ui-express";
import connectDB from "./config/database";
import { swaggerSpec } from "./config/swagger.config";
import dotenv from "dotenv";
import { myAppLoggerMiddleware } from "./winston";
import { eventBus } from "./eventBus";
import returnManifestRoutes from "./routes/returnManifest.routes";
import merchantsOrderRoutes from "./routes/orders/merchantsOrder.routes";
import settingsRoutes from "./routes/settings.routes";
import authRoutes from "./routes/auth.routes";
import cookieParser from "cookie-parser";

dotenv.config();
connectDB();
const app = express();

app.use(morgan("combined"));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(myAppLoggerMiddleware);

app.use("/api", routes);
app.use("/api/return-manifest", returnManifestRoutes);
app.use("/api/merchant-orders", merchantsOrderRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/auth", authRoutes);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec)); // ✅ Swagger

export default app;
