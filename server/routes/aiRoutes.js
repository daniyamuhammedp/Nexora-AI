// Defines protected AI interaction endpoints.

import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { chatWithAI } from "../controllers/aiController.js";
import { confirmAiTaskApproval } from "../controllers/aiApprovalController.js";
import { createAiRateLimit } from "../middleware/aiRateLimit.js";
import { chatWithAIStream } from "../controllers/aiStreamController.js";

const router = express.Router();

const chatLimit = createAiRateLimit({
  windowMs: Number(process.env.AI_CHAT_RATE_WINDOW_MS) || 60_000,
  limit: Number(process.env.AI_CHAT_RATE_LIMIT) || 20,
  name: "AI chat",
});
const approvalLimit = createAiRateLimit({
  windowMs: Number(process.env.AI_APPROVAL_RATE_WINDOW_MS) || 60_000,
  limit: Number(process.env.AI_APPROVAL_RATE_LIMIT) || 10,
  name: "AI approval",
});

router.post("/chat", protect, chatLimit, chatWithAI);
router.post("/chat/stream", protect, chatLimit, chatWithAIStream);
router.post(
  "/approvals/:approvalId/confirm",
  protect,
  approvalLimit,
  confirmAiTaskApproval,
);

export default router;