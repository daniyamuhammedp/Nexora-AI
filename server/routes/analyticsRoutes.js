// Defines protected AI monitoring and evaluation analytics endpoints.

import express from "express";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  getAiOverview,
  getAiUsage,
  getAiAgents,
  getAiEvaluations,
} from "../controllers/analyticsController.js";

const router = express.Router();

router.use(protect);
router.get("/ai/overview", getAiOverview);
router.get("/ai/usage", getAiUsage);
router.get("/ai/agents", getAiAgents);
router.get("/ai/evaluations", authorizeRoles("admin", "manager"), getAiEvaluations);

export default router;
