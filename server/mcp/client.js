// Connects the authenticated backend to its local Nexora MCP server.

import { Client } from "@modelcontextprotocol/client";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SERVER_ROOT = fileURLToPath(new URL("../", import.meta.url));
const MCP_SERVER = fileURLToPath(new URL("./server.js", import.meta.url));
const CLIENT_TIMEOUT_MS = 10_000;
const CLEANUP_TIMEOUT_MS = 3_000;
const INHERITED_CONFIG = [
  "DB_HOST",
  "DB_PORT",
  "DB_NAME",
  "DB_USER",
  "DB_PASSWORD",
  "CHROMA_URL",
  "CHROMA_COLLECTION",
  "GOOGLE_API_KEY",
  "GEMINI_EMBEDDING_MODEL",
];

const withTimeout = (operation, label, timeoutMs) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`MCP ${label} timed out.`);
      error.code = "MCP_TIMEOUT";
      reject(error);
    }, timeoutMs);
  });

  return Promise.race([operation, timeout]).finally(() => clearTimeout(timer));
};

const buildServerEnvironment = (userId) => {
  const env = getDefaultEnvironment();

  for (const name of INHERITED_CONFIG) {
    if (typeof process.env[name] === "string") {
      env[name] = process.env[name];
    }
  }

  env.NEXORA_MCP_USER_ID = String(userId);
  return env;
};

const connectMcpClient = async (userId) => {
  const authenticatedUserId = String(userId ?? "");

  if (!/^[1-9]\d*$/.test(authenticatedUserId)) {
    const error = new Error("An authenticated user is required for MCP.");
    error.code = "MCP_AUTH_REQUIRED";
    throw error;
  }

  const client = new Client({
    name: "nexora-ai-backend",
    version: "1.0.0",
  });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [MCP_SERVER],
    cwd: path.resolve(SERVER_ROOT),
    env: buildServerEnvironment(authenticatedUserId),
    stderr: "inherit",
  });

  try {
    await withTimeout(
      client.connect(transport),
      "server connection",
      CLIENT_TIMEOUT_MS,
    );
  } catch (cause) {
    try {
      await transport.close();
    } catch (cleanupError) {
      console.error(`MCP failed-connection cleanup failed (${cleanupError.name}).`);
    }

    const error = new Error("Unable to connect to the Nexora MCP server.", {
      cause,
    });
    error.code = cause.code === "MCP_TIMEOUT" ? "MCP_TIMEOUT" : "MCP_UNAVAILABLE";
    throw error;
  }

  let closePromise;
  const close = () => {
    if (!closePromise) {
      closePromise = withTimeout(
        client.close(),
        "client cleanup",
        CLEANUP_TIMEOUT_MS,
      ).catch(async (error) => {
        console.error(`MCP client cleanup failed (${error.code || error.name}).`);

        try {
          await withTimeout(
            transport.close(),
            "transport cleanup",
            CLEANUP_TIMEOUT_MS,
          );
        } catch (cleanupError) {
          console.error(
            `MCP transport cleanup failed (${cleanupError.code || cleanupError.name}).`,
          );
        }
      });
    }

    return closePromise;
  };

  return { client, close };
};

export { connectMcpClient };
