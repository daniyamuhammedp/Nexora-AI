// Defines protected routes for conversations and their messages.

import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  getConversations,
  createConversation,
  getMessages,
  createMessage,
  renameConversation,
  deleteConversation,
} from "../controllers/conversationController.js";

const router = express.Router();

router.use(protect);

router.get("/", getConversations);
router.post("/", createConversation);

router.get("/:id/messages", getMessages);
router.post("/:id/messages", createMessage);

router.put("/:id", renameConversation);
router.delete("/:id", deleteConversation);

export default router;