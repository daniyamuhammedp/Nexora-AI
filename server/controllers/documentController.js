// Handles document upload, retrieval, and deletion for authenticated users.

import fs from "fs";
import pool from "../config/db.js";
import {
  deleteDocumentChunks,
} from "../ai/vectorStore.js";
import { indexDocumentFile } from "../ai/documentProcessor.js";

export const uploadDocument = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      message: "Please select a PDF or TXT file.",
    });
  }

  let documentId;

  try {
    const [result] = await pool.execute(
      `INSERT INTO documents
       (user_id, name, original_name, file_path, mime_type, file_size, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        req.file.originalname,
        req.file.originalname,
        req.file.path,
        req.file.mimetype,
        req.file.size,
        "uploaded",
      ]
    );

    documentId = result.insertId;
  } catch (error) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    console.error("Upload document error:", error);

    return res.status(500).json({
      message: "Failed to upload document.",
    });
  }

  let chunkCount;

  try {
    const result = await indexDocumentFile({
      documentId,
      userId: req.user.id,
      documentName: req.file.originalname,
      filePath: req.file.path,
    });

    chunkCount = result.chunkCount;
  } catch (error) {
    console.error("Document indexing failed:", error.message);

    try {
      await pool.execute(
        `UPDATE documents
         SET status = ?
         WHERE id = ? AND user_id = ?`,
        ["failed", documentId, req.user.id]
      );
    } catch (statusError) {
      console.error("Failed to save document indexing status:", statusError.message);
    }

    const statusCode = [
      "CHROMA_UNAVAILABLE",
      "GOOGLE_API_KEY_MISSING",
    ].includes(error.code)
      ? 503
      : ["DOCUMENT_EMPTY", "UNSUPPORTED_DOCUMENT_TYPE"].includes(error.code)
        ? 422
        : 500;

    return res.status(statusCode).json({
      success: false,
      message: "Document uploaded, but indexing failed. The file is retained.",
      document: {
        id: documentId,
        name: req.file.originalname,
        original_name: req.file.originalname,
        mime_type: req.file.mimetype,
        file_size: req.file.size,
        status: "failed",
      },
    });
  }

  try {
    await pool.execute(
      `UPDATE documents
       SET status = ?
       WHERE id = ? AND user_id = ?`,
      ["indexed", documentId, req.user.id]
    );
  } catch (error) {
    try {
      await deleteDocumentChunks({ documentId, userId: req.user.id });
    } catch (cleanupError) {
      console.error("Failed to remove vectors after status update error:", cleanupError.message);
    }

    console.error("Failed to save indexed document status:", error.message);
    return res.status(500).json({
      message: "Document indexing completed, but its status could not be saved.",
    });
  }

  return res.status(201).json({
    message: "Document uploaded and indexed successfully.",
    document: {
      id: documentId,
      name: req.file.originalname,
      original_name: req.file.originalname,
      mime_type: req.file.mimetype,
      file_size: req.file.size,
      status: "indexed",
      chunk_count: chunkCount,
    },
  });
};

export const getDocuments = async (req, res) => {
  try {
    const [documents] = await pool.execute(
      `SELECT id, name, original_name, mime_type, file_size,
              status, created_at, updated_at
       FROM documents
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.status(200).json({ documents });
  } catch (error) {
    console.error("Get documents error:", error);

    res.status(500).json({
      message: "Failed to retrieve documents.",
    });
  }
};

export const deleteDocument = async (req, res) => {
  try {
    const [documents] = await pool.execute(
      `SELECT id, file_path
       FROM documents
       WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (documents.length === 0) {
      return res.status(404).json({
        message: "Document not found.",
      });
    }

    const document = documents[0];

    try {
      await deleteDocumentChunks({
        documentId: document.id,
        userId: req.user.id,
      });
    } catch (error) {
      console.error("Delete document vectors error:", error.message);
      return res.status(503).json({
        message: "Document vectors could not be removed. Try again when ChromaDB is available.",
      });
    }

    await pool.execute(
      `DELETE FROM documents WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (document.file_path && fs.existsSync(document.file_path)) {
      fs.unlinkSync(document.file_path);
    }

    res.status(200).json({
      message: "Document deleted successfully.",
    });
  } catch (error) {
    console.error("Delete document error:", error);

    res.status(500).json({
      message: "Failed to delete document.",
    });
  }
};