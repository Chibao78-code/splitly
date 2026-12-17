import { Router } from "express";
import {
  getApiTestHandler,
  getHealthHandler,
  getLivenessHandler,
  getReadinessHandler,
} from "./system.controller.js";

const systemRouter = Router();

systemRouter.get("/livez", getLivenessHandler);
systemRouter.get("/readyz", getReadinessHandler);
systemRouter.get("/health", getHealthHandler);
systemRouter.get("/api/test", getApiTestHandler);

export default systemRouter;
