// Creates and safely records AI execution and evaluation metrics.

import crypto from "node:crypto";
import pool from "../config/db.js";

let tablePromise;

const ensureMonitoringTables = async () => {
  if (!tablePromise) {
    tablePromise = (async () => {
      await pool.execute(`
        CREATE TABLE IF NOT EXISTS ai_execution_logs (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          user_id INT NOT NULL,
          conversation_id VARCHAR(20) NULL,
          request_id CHAR(36) NOT NULL,
          selected_agent VARCHAR(32) NULL,
          model VARCHAR(100) NULL,
          execution_status VARCHAR(16) NOT NULL,
          routing_duration_ms INT UNSIGNED NULL,
          retrieval_duration_ms INT UNSIGNED NULL,
          tool_duration_ms INT UNSIGNED NULL,
          generation_duration_ms INT UNSIGNED NULL,
          total_duration_ms INT UNSIGNED NULL,
          input_tokens INT UNSIGNED NULL,
          output_tokens INT UNSIGNED NULL,
          total_tokens INT UNSIGNED NULL,
          safe_error_code VARCHAR(100) NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_ai_request_id (request_id),
          KEY idx_ai_execution_user_created (user_id, created_at),
          KEY idx_ai_execution_status_created (execution_status, created_at),
          KEY idx_ai_execution_agent_created (selected_agent, created_at)
        )
      `);

      await pool.execute(`
        CREATE TABLE IF NOT EXISTS ai_evaluation_results (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          evaluation_id CHAR(36) NOT NULL,
          test_case_identifier VARCHAR(150) NOT NULL,
          agent_type VARCHAR(32) NOT NULL,
          evaluation_metric VARCHAR(100) NOT NULL,
          score DECIMAL(5,4) NOT NULL,
          passed BOOLEAN NOT NULL,
          evaluation_method VARCHAR(50) NOT NULL,
          execution_reference CHAR(36) NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_ai_evaluation_case_metric (
            test_case_identifier, evaluation_metric, evaluation_id
          ),
          KEY idx_ai_evaluation_agent_created (agent_type, created_at),
          KEY idx_ai_evaluation_passed_created (passed, created_at)
        )
      `);
    })().catch((error) => {
      tablePromise = undefined;
      throw error;
    });
  }

  return tablePromise;
};

const createRequestId = () => crypto.randomUUID();

const safeErrorCode = (error) => {
  if (!error || typeof error.code !== "string") return null;
  return error.code.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 100);
};

const recordAiExecution = async ({
  userId,
  conversationId = null,
  requestId = createRequestId(),
  selectedAgent = null,
  model = process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  status = "success",
  routingDurationMs = null,
  retrievalDurationMs = null,
  toolDurationMs = null,
  generationDurationMs = null,
  totalDurationMs = null,
  inputTokens = null,
  outputTokens = null,
  totalTokens = null,
  error = null,
}) => {
  try {
    await ensureMonitoringTables();
    await pool.execute(
      `INSERT INTO ai_execution_logs (
         user_id, conversation_id, request_id, selected_agent, model,
         execution_status, routing_duration_ms, retrieval_duration_ms,
         tool_duration_ms, generation_duration_ms, total_duration_ms,
         input_tokens, output_tokens, total_tokens, safe_error_code
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(userId),
        conversationId ? String(conversationId).slice(0, 20) : null,
        requestId,
        selectedAgent ? String(selectedAgent).slice(0, 32) : null,
        model.slice(0, 100),
        status === "success" ? "success" : "failure",
        routingDurationMs,
        retrievalDurationMs,
        toolDurationMs,
        generationDurationMs,
        totalDurationMs,
        inputTokens,
        outputTokens,
        totalTokens,
        safeErrorCode(error),
      ],
    );
    return requestId;
  } catch (monitoringError) {
    console.error(
      `AI monitoring write failed (${monitoringError.code || monitoringError.name || "unknown"}).`,
    );
    return null;
  }
};

const recordEvaluation = async ({
  testCaseIdentifier,
  agentType,
  metric,
  score,
  passed,
  method = "deterministic",
  executionReference = null,
}) => {
  try {
    await ensureMonitoringTables();
    const evaluationId = crypto.randomUUID();
    await pool.execute(
      `INSERT INTO ai_evaluation_results (
         evaluation_id, test_case_identifier, agent_type,
         evaluation_metric, score, passed, evaluation_method,
         execution_reference
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        evaluationId,
        String(testCaseIdentifier).slice(0, 150),
        String(agentType).slice(0, 32),
        String(metric).slice(0, 100),
        Math.max(0, Math.min(1, Number(score))),
        passed ? 1 : 0,
        String(method).slice(0, 50),
        executionReference,
      ],
    );
    return evaluationId;
  } catch (error) {
    console.error(
      `AI evaluation write failed (${error.code || error.name || "unknown"}).`,
    );
    return null;
  }
};

export {
  createRequestId,
  ensureMonitoringTables,
  recordAiExecution,
  recordEvaluation,
};
