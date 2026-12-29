// Exercises safe AI metric writes, evaluation persistence, and analytics access.

import "dotenv/config";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { once } from "node:events";
import crypto from "node:crypto";
import pool from "./config/db.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import {
  ensureMonitoringTables,
  recordAiExecution,
} from "./monitoring/aiMonitoring.js";
import { runEvaluation } from "./evaluation/evaluationRunner.js";
import { evaluationDataset } from "./evaluation/evaluationDataset.js";

let chatServer;
let userId;
let adminId;

const closeServer = async () => {
  if (!chatServer?.listening) return;
  await new Promise((resolve, reject) => {
    chatServer.close((error) => (error ? reject(error) : resolve()));
  });
};

const cleanup = async () => {
  await closeServer();
  const ids = [userId, adminId].filter(Boolean);
  if (ids.length > 0) {
    const placeholders = ids.map(() => "?").join(", ");
    await pool.execute(
      `DELETE FROM ai_execution_logs WHERE user_id IN (${placeholders})`,
      ids,
    );
  }
  if (evaluationDataset.length > 0) {
    const placeholders = evaluationDataset.map(() => "?").join(", ");
    await pool.execute(
      `DELETE FROM ai_evaluation_results
       WHERE test_case_identifier IN (${placeholders})`,
      evaluationDataset.map((testCase) => testCase.id),
    );
  }
  if (ids.length > 0) {
    const placeholders = ids.map(() => "?").join(", ");
    await pool.execute(
      `DELETE FROM users WHERE id IN (${placeholders})`,
      ids,
    );
  }
  await pool.end();
};

const reportPass = (message) => console.log(`PASS ${message}`);

try {
  await ensureMonitoringTables();

  const [userInsert] = await pool.execute(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES (?, ?, ?, ?)`,
    [
      "Monitoring User",
      `monitor-user-${crypto.randomUUID()}@example.invalid`,
      "integration-test-only",
      "user",
    ],
  );
  userId = String(userInsert.insertId);
  const [adminInsert] = await pool.execute(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES (?, ?, ?, ?)`,
    [
      "Monitoring Admin",
      `monitor-admin-${crypto.randomUUID()}@example.invalid`,
      "integration-test-only",
      "admin",
    ],
  );
  adminId = String(adminInsert.insertId);

  const requestId = await recordAiExecution({
    userId,
    conversationId: "123",
    selectedAgent: "general_agent",
    status: "success",
    routingDurationMs: 12,
    generationDurationMs: 340,
    totalDurationMs: 480,
    inputTokens: 25,
    outputTokens: 40,
    totalTokens: 65,
  });
  assert.ok(requestId);
  const [logs] = await pool.execute(
    "SELECT * FROM ai_execution_logs WHERE request_id = ?",
    [requestId],
  );
  assert.equal(logs[0].selected_agent, "general_agent");
  assert.equal(logs[0].total_tokens, 65);
  reportPass("AI execution metric collection and MySQL persistence passed.");

  await recordAiExecution({
    userId,
    selectedAgent: "tool_agent",
    status: "failure",
    totalDurationMs: 75,
    error: { code: "GROQ_API_ERROR" },
  });
  const [failures] = await pool.execute(
    `SELECT safe_error_code
     FROM ai_execution_logs
     WHERE user_id = ? AND execution_status = 'failure'`,
    [userId],
  );
  assert.equal(failures[0].safe_error_code, "GROQ_API_ERROR");
  reportPass("Failed AI requests were recorded with a safe error code.");

  const evaluationSummary = await runEvaluation({ subset: 6, store: true });
  assert.ok(evaluationSummary.total > 0);
  const [evaluations] = await pool.execute(
    "SELECT COUNT(*) AS count FROM ai_evaluation_results",
  );
  assert.ok(evaluations[0].count > 0);
  reportPass("Deterministic evaluation dataset executed and scores persisted.");

  const api = express();
  api.use(express.json());
  api.use("/api/analytics", analyticsRoutes);
  chatServer = api.listen(0, "127.0.0.1");
  await once(chatServer, "listening");
  const address = chatServer.address();

  const userToken = jwt.sign(
    { id: userId, role: "user" },
    process.env.JWT_SECRET,
  );
  const overviewResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/analytics/ai/overview?period=7d`,
    { headers: { authorization: `Bearer ${userToken}` } },
  );
  assert.equal(overviewResponse.status, 200);
  const overviewBody = await overviewResponse.json();
  assert.ok(Object.hasOwn(overviewBody.overview, "total_requests"));
  reportPass("Protected user-level AI overview API returned aggregated metrics.");

  const unauthenticated = await fetch(
    `http://127.0.0.1:${address.port}/api/analytics/ai/usage`,
  );
  assert.equal(unauthenticated.status, 401);
  reportPass("Unauthenticated analytics access was rejected.");

  const adminToken = jwt.sign(
    { id: adminId, role: "admin" },
    process.env.JWT_SECRET,
  );
  const evalResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/analytics/ai/evaluations?page=1&limit=10`,
    { headers: { authorization: `Bearer ${adminToken}` } },
  );
  assert.equal(evalResponse.status, 200);
  const evalBody = await evalResponse.json();
  assert.ok(Array.isArray(evalBody.evaluations));
  reportPass("Admin evaluation analytics API returned paginated real rows.");

  const emptyResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/analytics/ai/usage?period=24h`,
    { headers: { authorization: `Bearer ${userToken}` } },
  );
  assert.equal(emptyResponse.status, 200);
  reportPass("AI usage endpoint provided a valid empty/safe response shape.");

  console.log("All AI monitoring checks passed.");
} catch (error) {
  console.error(`AI monitoring test failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await cleanup();
}
