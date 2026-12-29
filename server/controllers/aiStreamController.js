// Streams guarded AI responses over SSE and persists only completed responses.

import pool from "../config/db.js";
import { runStreamingKnowledgeGraph } from "../ai/graph.js";
import {
  sanitizeOutput,
  validateChatRequest,
} from "../ai/guardrails.js";
import {
  createRequestId,
  recordAiExecution,
} from "../monitoring/aiMonitoring.js";

const writeSse = (res, event, data) => {
  if (res.writableEnded || res.destroyed) return false;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
  return true;
};

const safeGraphError = (error) => {
  if (error.code === "GROQ_API_KEY_MISSING") {
    return "The AI provider is not configured.";
  }
  if (error.code === "GROQ_API_ERROR" && error.status === 429) {
    return "The AI service is temporarily rate-limited. Please try again shortly.";
  }
  if (error.code === "CHROMA_UNAVAILABLE") {
    return "Document retrieval is temporarily unavailable.";
  }
  if (error.code === "GOOGLE_API_KEY_MISSING") {
    return "Document retrieval is not configured.";
  }
  if (error.code === "REQUEST_ABORTED") {
    return null;
  }
  return "The AI response could not be completed.";
};

const insertUserMessage = async (connection, conversationId, userId, message) => {
  const [result] = await connection.execute(
    `INSERT INTO messages (conversation_id, role, content)
     VALUES (?, 'user', ?)`,
    [conversationId, message],
  );
  await connection.execute(
    `UPDATE conversations
     SET updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND user_id = ?`,
    [conversationId, userId],
  );
  return result.insertId;
};

const chatWithAIStream = async (req, res) => {
  const requestId = createRequestId();
  const requestStartedAt = Date.now();
  let graphResult;
  let usage = {};
  const validation = validateChatRequest(req.body);

  if (!validation.valid) {
    return res.status(400).json({
      success: false,
      message: validation.message,
    });
  }

  const { conversationId, message } = validation.data;
  const [conversations] = await pool.execute(
    `SELECT id
     FROM conversations
     WHERE id = ? AND user_id = ?`,
    [conversationId, req.user.id],
  );

  if (conversations.length === 0) {
    return res.status(404).json({
      success: false,
      message: "Conversation not found.",
    });
  }

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const abortController = new AbortController();
  let disconnected = false;

  req.on("aborted", () => {
    disconnected = true;
    abortController.abort();
  });
  res.on("close", () => {
    if (!res.writableEnded) {
      disconnected = true;
      abortController.abort();
    }
  });

  writeSse(res, "start", { conversationId });

  let userMessageRow;
  const connection = await pool.getConnection();

  try {
    const [history] = await connection.execute(
      `SELECT role, content
       FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 12`,
      [conversationId],
    );
    history.reverse();

    await connection.beginTransaction();
    const userInsertId = await insertUserMessage(
      connection,
      conversationId,
      req.user.id,
      message.trim(),
    );

    const [userInsert] = await connection.execute(
      `SELECT id, conversation_id, role, content, created_at
       FROM messages
       WHERE id = ?`,
      [userInsertId],
    );
    userMessageRow = userInsert[0];
    await connection.commit();

    if (disconnected) {
      res.end();
      return;
    }

    try {
      graphResult = await runStreamingKnowledgeGraph({
        question: message.trim(),
        userId: req.user.id,
        history,
        abortSignal: abortController.signal,
        onStatus: (status) => writeSse(res, "status", status),
        onUsage: (nextUsage) => { usage = nextUsage; },
        onToken: (content) =>
          writeSse(res, "token", { content: sanitizeOutput(content) }),
      });
    } catch (error) {
      await recordAiExecution({
        userId: req.user.id,
        conversationId,
        requestId,
        status: "failure",
        totalDurationMs: Date.now() - requestStartedAt,
        error,
      });
      await recordAiExecution({
        userId: req.user.id,
        conversationId,
        requestId,
        status: "failure",
        totalDurationMs: Date.now() - requestStartedAt,
        error,
      });
      if (error.code !== "REQUEST_ABORTED") {
        console.error(
          `Streaming chat failed (${error.code || error.name || "unknown"}, status ${error.status || "none"}).`,
        );
      }
      if (disconnected || error.code === "REQUEST_ABORTED") {
        res.end();
        return;
      }

      const safeMessage = safeGraphError(error);
      writeSse(res, "error", { message: safeMessage });
      res.end();
      return;
    }

    if (disconnected) {
      res.end();
      return;
    }

    const completeAnswer = sanitizeOutput(graphResult.answer || "");
    if (!completeAnswer.trim()) {
      console.error("Streaming workflow returned an empty validated answer.");
      writeSse(res, "error", {
        message: "The AI response could not be completed.",
      });
      res.end();
      return;
    }

    const sources = (graphResult.sources || []).map((source) => ({
      documentId: source.documentId,
      documentName: source.documentName,
    }));
    const pendingApprovals = (graphResult.pendingApprovals || []).map(
      (proposal) => ({
        approvalId: proposal.approvalId,
        expiresAt: proposal.expiresAt,
        task: proposal.task,
      }),
    );

    await connection.beginTransaction();
    const [assistantResult] = await connection.execute(
      `INSERT INTO messages (conversation_id, role, content)
       VALUES (?, 'assistant', ?)`,
      [conversationId, completeAnswer.trim()],
    );
    await connection.execute(
      `UPDATE conversations
       SET updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [conversationId, req.user.id],
    );
    const [assistantRows] = await connection.execute(
      `SELECT id, conversation_id, role, content, created_at
       FROM messages
       WHERE id = ?`,
      [assistantResult.insertId],
    );
    await connection.commit();

    if (disconnected) {
      res.end();
      return;
    }

    await recordAiExecution({
      userId: req.user.id,
      conversationId,
      requestId,
      selectedAgent: graphResult.executionMetadata.selectedAgent,
      status: "success",
      routingDurationMs: graphResult.executionMetadata.routingDurationMs,
      retrievalDurationMs: graphResult.executionMetadata.retrievalDurationMs,
      toolDurationMs: graphResult.executionMetadata.toolDurationMs,
      generationDurationMs: graphResult.executionMetadata.generationDurationMs,
      totalDurationMs: Date.now() - requestStartedAt,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    });

    writeSse(res, "metadata", {
      agent: graphResult.executionMetadata.selectedAgent,
      route: graphResult.executionMetadata.route,
      sources,
      toolsUsed: graphResult.executionMetadata.toolsUsed || [],
      pendingApprovals,
    });
    writeSse(res, "done", {
      conversationId,
      messageId: String(assistantRows[0].id),
      userMessage: userMessageRow,
      assistantMessage: assistantRows[0],
      sources,
      pendingApprovals,
    });
    res.end();
  } catch (error) {
    try {
      await connection.rollback();
    } catch {}

    if (!disconnected) {
      const safeMessage = safeGraphError(error) || "The AI response was cancelled.";
      writeSse(res, "error", { message: safeMessage });
    }
    res.end();
  } finally {
    connection.release();
  }
};

export { chatWithAIStream, writeSse };
