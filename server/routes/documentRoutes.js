// Defines protected API routes for document management.

import express from "express";
import upload from "../middleware/uploadMiddleware.js";
import {
  uploadDocument,
  getDocuments,
  deleteDocument,
} from "../controllers/documentController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getDocuments);
router.post("/upload", protect, upload.single("document"), uploadDocument);
router.delete("/:id", protect, deleteDocument);

export default router;