// 3rd-party lib
import cors from "cors";
import path from "path";
import morgan from "morgan";
import express, { json } from "express";
import cookieParser from "cookie-parser";

// local modules
import rootRouter from "@/routes";

import { globalErrorHandler } from "@/core/middlewares/error/global-error-handler";
import { rateLimitMiddleware } from "@/core/middlewares/rate-limit/rate-limit.middleware";
import { trackSessionMiddleware } from "@/core/middlewares/analytics/track-session.middleware";

import { CORS_OPTIONS } from "@/common/cors";

// app
const app = express();
app.disable("x-powered-by");

// Global middlewares
app.use(json());
app.use(cors(CORS_OPTIONS));
app.use(cookieParser());
app.use(trackSessionMiddleware);
app.use(morgan("dev"));

// Routes
app.use("/public", express.static(path.join(__dirname, "../public")));
app.use("/api/v1", rateLimitMiddleware, rootRouter);

// Global Error Handler ------ Latest Middleware
app.use(globalErrorHandler);

export { app };
