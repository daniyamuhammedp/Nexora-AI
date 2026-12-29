
/* Handles AI chat requests and stores generated responses in MySQL. */

import pool from "../config/db.js";
import { runKnowledgeGraph } from "../ai/graph.js";
import {
  sanitizeOutput,
  validateChatRequest,
} from "../ai/guardrails.js";
import {
  createRequestId,
  recordAiExecution,
} from "../monitoring/aiMonitoring.js";

const chatWithAI = async (req, res) => {
  const requestId = createRequestId();
  const requestStartedAt = Date.now();
  try {
    const validation = validateChatRequest(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
      });
    }
    const { conversationId, message } = validation.data;

    // Verify conversation ownership.
    const [conversations] = await pool.execute(
      `SELECT id
       FROM conversations
       WHERE id = ? AND user_id = ?`,
      [conversationId, req.user.id]
    );

    if (conversations.length === 0) {
      return res.status(404).json({
        message: "Conversation not found.",
      });
    }

    // Load previous conversation history.
    const [history] = await pool.execute(
      `SELECT role, content
       FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 12`,
      [conversationId]
    );

    history.reverse();

    let aiResponse;
    let sources = [];
    let graphResult;

    // Generate response through LangGraph.
    try {
      graphResult = await runKnowledgeGraph({
        question: message.trim(),
        userId: req.user.id,
        history,
      });

      aiResponse = sanitizeOutput(graphResult.answer);
      sources = graphResult.sources || [];

    } catch (error) {
      console.error(
        "LangGraph / AI request failed:",
        error.message
      );
      await recordAiExecution({
        userId: req.user.id,
        conversationId,
        requestId,
        status: "failure",
        totalDurationMs: Date.now() - requestStartedAt,
        error,
      });

      if (error.code === "GOOGLE_API_KEY_MISSING") {
        return res.status(503).json({
          message: "Document retrieval is not configured. Set GOOGLE_API_KEY on the server.",
        });
      }

      if (error.code === "CHROMA_UNAVAILABLE") {
        return res.status(503).json({
          message: "Document retrieval is temporarily unavailable. Try again shortly.",
        });
      }

      if (error.code === "GROQ_API_KEY_MISSING") {
        return res.status(503).json({
          message: "Groq is not configured. Set GROQ_API_KEY on the server.",
        });
      }

      if (error.code === "GROQ_API_ERROR") {
        if (error.status === 401 || error.status === 403) {
          return res.status(502).json({
            message: "Groq rejected the API key or model access.",
          });
        }

        if (error.status === 404) {
          return res.status(502).json({
            message: "The configured Groq model was not found. Check GROQ_MODEL.",
          });
        }

        if (error.status === 429) {
          return res.status(503).json({
            message: "Groq is rate-limiting requests. Please try again shortly.",
          });
        }

        return res.status(502).json({
          message: "The Groq API request failed. Check the server logs.",
        });
      }

      return res.status(502).json({
        message: "The AI workflow failed to complete the request.",
      });
    }

    if (
      typeof aiResponse !== "string" ||
      !aiResponse.trim()
    ) {
      throw new Error("The AI returned an empty response.");
    }

    // Save both messages together in MySQL.
    const connection = await pool.getConnection();

    let savedMessages;

    try {
      await connection.beginTransaction();

      const [userResult] = await connection.execute(
        `INSERT INTO messages (conversation_id, role, content)
         VALUES (?, ?, ?)`,
        [conversationId, "user", message.trim()]
      );

      const [assistantResult] = await connection.execute(
        `INSERT INTO messages (conversation_id, role, content)
         VALUES (?, ?, ?)`,
        [conversationId, "assistant", aiResponse.trim()]
      );

      await connection.execute(
        `UPDATE conversations
         SET updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [conversationId, req.user.id]
      );

      const [rows] = await connection.execute(
        `SELECT id, conversation_id, role, content, created_at
         FROM messages
         WHERE id IN (?, ?)
         ORDER BY id ASC`,
        [userResult.insertId, assistantResult.insertId]
      );

      savedMessages = rows;

      await connection.commit();

    } catch (error) {
      await connection.rollback();
      throw error;

    } finally {
      connection.release();
    }

    // Return saved messages and retrieved document sources.
    await recordAiExecution({
      userId: req.user.id,
      conversationId,
      requestId,
      selectedAgent: graphResult.executionMetadata.selectedAgent,
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      status: "success",
      routingDurationMs: graphResult.executionMetadata.routingDurationMs,
      retrievalDurationMs: graphResult.executionMetadata.retrievalDurationMs,
      toolDurationMs: graphResult.executionMetadata.toolDurationMs,
      generationDurationMs: graphResult.executionMetadata.generationDurationMs,
      totalDurationMs: Date.now() - requestStartedAt,
    });

    return res.status(200).json({
      message: "AI response generated successfully.",
      conversationId,
      userMessage: savedMessages[0],
      assistantMessage: savedMessages[1],
      sources: sources.map((source) => ({
        documentId: source.documentId,
        documentName: source.documentName,
      })),
      execution: {
        selectedAgent: graphResult.executionMetadata.selectedAgent,
        route: graphResult.executionMetadata.route,
        toolsUsed: graphResult.executionMetadata.toolsUsed,
        sourceCount: graphResult.executionMetadata.sourceCount,
        durationMs: graphResult.executionMetadata.durationMs,
      },
      pendingApprovals: (graphResult.pendingApprovals || []).map((proposal) => ({
        approvalId: proposal.approvalId,
        expiresAt: proposal.expiresAt,
        task: proposal.task,
      })),
    });

  } catch (error) {
    console.error("AI chat error:", error);
    await recordAiExecution({
      userId: req.user.id,
      conversationId: req.body?.conversationId,
      requestId,
      status: "failure",
      totalDurationMs: Date.now() - requestStartedAt,
      error,
    });

    return res.status(500).json({
      message: "Failed to generate an AI response.",
    });
  }
};

export { chatWithAI };
