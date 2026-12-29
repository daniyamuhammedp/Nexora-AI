// Defines protected API routes for AI agent management.

import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  getAgents,
  createAgent,
  updateAgent,
  deleteAgent,
} from "../controllers/agentController.js";

const router = express.Router();

router.use(protect);

router.get("/", getAgents);
router.post("/", createAgent);
router.put("/:id", updateAgent);
router.delete("/:id", deleteAgent);

export default router;