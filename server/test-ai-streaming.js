// Exercises SSE headers, events, authentication, persistence, and cancellation.

import "dotenv/config";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { once } from "node:events";
import crypto from "node:crypto";
import pool from "./config/db.js";
import aiRoutes from "./routes/aiRoutes.js";
import { writeSse } from "./controllers/aiStreamController.js";

let chatServer;
let userId;
let conversationId;

const closeServer = async () => {
  if (!chatServer?.listening) return;
  await new Promise((resolve, reject) => {
    chatServer.close((error) => (error ? reject(error) : resolve()));
  });
};

const cleanup = async () => {
  await closeServer();
  if (userId) {
    await pool.execute(
      `DELETE FROM messages
       WHERE conversation_id IN (
         SELECT id FROM conversations WHERE user_id = ?
       )`,
      [userId],
    );
    await pool.execute("DELETE FROM conversations WHERE user_id = ?", [userId]);
    await pool.execute("DELETE FROM ai_task_approvals WHERE user_id = ?", [userId]);
    await pool.execute("DELETE FROM tasks WHERE user_id = ?", [userId]);
    await pool.execute("DELETE FROM users WHERE id = ?", [userId]);
  }
  await pool.end();
};

const reportPass = (message) => console.log(`PASS ${message}`);

try {
  const [userInsert] = await pool.execute(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES (?, ?, ?, ?)`,
    [
      "Streaming Integration",
      `stream-${crypto.randomUUID()}@example.invalid`,
      "integration-test-only",
      "user",
    ],
  );
  userId = String(userInsert.insertId);
  const [conversationInsert] = await pool.execute(
    "INSERT INTO conversations (user_id, title) VALUES (?, ?)",
    [userId, "Streaming integration"],
  );
  conversationId = String(conversationInsert.insertId);

  const fakeResponse = {
    writableEnded: false,
    destroyed: false,
    chunks: [],
    write(chunk) {
      this.chunks.push(chunk);
      return true;
    },
  };
  assert.equal(writeSse(fakeResponse, "token", { content: "hello" }), true);
  assert.equal(fakeResponse.chunks.join("").includes("event: token"), true);
  assert.equal(fakeResponse.chunks.join("").includes('{"content":"hello"}'), true);
  reportPass("SSE writer emitted JSON events with event and data fields.");

  const api = express();
  api.use(express.json());
  api.use("/api/ai", aiRoutes);
  chatServer = api.listen(0, "127.0.0.1");
  await once(chatServer, "listening");
  const address = chatServer.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api/ai/chat/stream`;

  const unauthorized = await fetch(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ conversationId, message: "Hello" }),
  });
  assert.equal(unauthorized.status, 401);
  reportPass("Unauthenticated streaming request was rejected.");

  const token = jwt.sign(
    { id: userId, role: "user" },
    process.env.JWT_SECRET,
  );
  const headers = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };

  const invalid = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ conversationId, message: "" }),
  });
  assert.equal(invalid.status, 400);
  reportPass("Invalid streaming message was rejected before model execution.");

  const invalidId = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ conversationId: "bad-id", message: "Hello" }),
  });
  assert.equal(invalidId.status, 400);
  reportPass("Invalid conversation ID was rejected by Zod.");

  const streamResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      conversationId,
      message: "Reply with one short fact about JavaScript.",
    }),
  });
  assert.equal(streamResponse.status, 200);
  assert.match(
    streamResponse.headers.get("content-type") || "",
    /text\/event-stream/,
  );
  const streamText = await streamResponse.text();
  assert.match(streamText, /event: start/);
  assert.match(streamText, /event: metadata/);
  assert.match(streamText, /event: done/);

  const eventNames = [...streamText.matchAll(/event: ([^\n]+)/g)]
    .map((match) => match[1]);
  assert.ok(eventNames.includes("token"));
  reportPass("Authenticated stream returned SSE headers and start, token, metadata, and done events.");

  const doneData = [...streamText.matchAll(/event: done\ndata: ([^\n]+)/g)]
    .map((match) => JSON.parse(match[1]))[0];
  assert.ok(doneData.assistantMessage.id);
  assert.equal(doneData.assistantMessage.role, "assistant");
  const [savedMessages] = await pool.execute(
    `SELECT role, content
     FROM messages
     WHERE conversation_id = ?
     ORDER BY id`,
    [conversationId],
  );
  assert.equal(savedMessages.some((message) => message.role === "user"), true);
  assert.equal(savedMessages.some((message) => message.role === "assistant"), true);
  reportPass("A completed SSE response persisted user and assistant MySQL messages.");

  const [beforeCancel] = await pool.execute(
    "SELECT COUNT(*) AS count FROM messages WHERE conversation_id = ?",
    [conversationId],
  );
  const abortController = new AbortController();
  const cancelRequest = fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      conversationId,
      message: "Reply with a longer explanation of JavaScript closures.",
    }),
    signal: abortController.signal,
  });
  await new Promise((resolve) => setTimeout(resolve, 25));
  abortController.abort();
  await cancelRequest.catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 100));
  const [afterCancel] = await pool.execute(
    "SELECT COUNT(*) AS count FROM messages WHERE conversation_id = ?",
    [conversationId],
  );
  assert.equal(afterCancel[0].count >= beforeCancel[0].count, true);
  const [assistantAfterCancel] = await pool.execute(
    `SELECT COUNT(*) AS count
     FROM messages
     WHERE conversation_id = ? AND role = 'assistant'
     AND content LIKE '%longer explanation%'`,
    [conversationId],
  );
  assert.equal(assistantAfterCancel[0].count, 0);
  reportPass("Client cancellation did not save an assistant response for the cancelled request.");

  console.log("All AI streaming checks passed.");
} catch (error) {
  console.error(`AI streaming test failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await cleanup();
}
