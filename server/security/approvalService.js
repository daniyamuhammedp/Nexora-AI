// Creates and confirms secure, single-use AI task approval proposals.

import crypto from "node:crypto";
import * as z from "zod/v4";
import pool from "../config/db.js";

const APPROVAL_TTL_MS = 15 * 60 * 1000;
const taskStatuses = ["To Do", "In Progress", "Review", "Completed"];
const taskPriorities = ["Low", "Medium", "High", "Urgent"];

const taskProposalSchema = z.strictObject({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),
  assignee: z.string().trim().max(150).nullable().optional(),
  status: z.enum(taskStatuses).optional(),
  priority: z.enum(taskPriorities).optional(),
  due_date: z.iso.date().nullable().optional(),
});

const ensureApprovalTable = async (connection = pool) => {
  await connection.execute(`
    CREATE TABLE IF NOT EXISTS ai_task_approvals (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      approval_token_hash CHAR(64) NOT NULL,
      user_id INT NOT NULL,
      task_json JSON NOT NULL,
      expires_at DATETIME NOT NULL,
      used_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_ai_task_approval_hash (approval_token_hash),
      KEY idx_ai_task_approval_user (user_id),
      KEY idx_ai_task_approval_expiry (expires_at)
    )
  `);
};

const hashApprovalId = (approvalId) =>
  crypto.createHash("sha256").update(approvalId).digest("hex");

const createTaskApproval = async (userId, proposal) => {
  const parsed = taskProposalSchema.safeParse(proposal);
  if (!parsed.success) {
    const error = new Error("The task proposal is invalid.");
    error.code = "INVALID_TASK_PROPOSAL";
    throw error;
  }

  await ensureApprovalTable();
  const approvalId = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + APPROVAL_TTL_MS);
  const task = {
    title: parsed.data.title,
    description: parsed.data.description || null,
    assignee: parsed.data.assignee || null,
    status: parsed.data.status || "To Do",
    priority: parsed.data.priority || "Medium",
    due_date: parsed.data.due_date || null,
  };

  await pool.execute(
    `INSERT INTO ai_task_approvals
       (approval_token_hash, user_id, task_json, expires_at)
     VALUES (?, ?, ?, ?)`,
    [hashApprovalId(approvalId), Number(userId), JSON.stringify(task), expiresAt],
  );

  return {
    approvalId,
    expiresAt: expiresAt.toISOString(),
    task,
  };
};

const confirmTaskApproval = async (approvalId, userId) => {
  if (!/^[a-f0-9]{64}$/.test(approvalId || "")) {
    const error = new Error("The approval identifier is invalid.");
    error.code = "INVALID_APPROVAL";
    throw error;
  }

  const connection = await pool.getConnection();
  try {
    await ensureApprovalTable(connection);
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT id, user_id, task_json, expires_at, used_at
       FROM ai_task_approvals
       WHERE approval_token_hash = ?`,
      [hashApprovalId(approvalId)],
    );
    const proposal = rows[0];

    if (!proposal) {
      const error = new Error("The approval was not found.");
      error.code = "INVALID_APPROVAL";
      throw error;
    }
    if (Number(proposal.user_id) !== Number(userId)) {
      const error = new Error("This approval belongs to another user.");
      error.code = "APPROVAL_USER_MISMATCH";
      throw error;
    }
    if (proposal.used_at) {
      const error = new Error("This approval has already been used.");
      error.code = "APPROVAL_REUSED";
      throw error;
    }
    if (new Date(proposal.expires_at).getTime() <= Date.now()) {
      const error = new Error("This approval has expired.");
      error.code = "APPROVAL_EXPIRED";
      throw error;
    }

    const storedProposal =
      typeof proposal.task_json === "string"
        ? JSON.parse(proposal.task_json)
        : proposal.task_json;
    const parsed = taskProposalSchema.safeParse(storedProposal);
    if (!parsed.success) {
      const error = new Error("The stored task proposal is invalid.");
      error.code = "INVALID_TASK_PROPOSAL";
      throw error;
    }

    const task = {
      title: parsed.data.title,
      description: parsed.data.description || null,
      assignee: parsed.data.assignee || null,
      status: parsed.data.status || "To Do",
      priority: parsed.data.priority || "Medium",
      due_date: parsed.data.due_date || null,
    };
    const [insertResult] = await connection.execute(
      `INSERT INTO tasks
         (user_id, title, description, assignee, status, priority, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(userId),
        task.title,
        task.description,
        task.assignee,
        task.status,
        task.priority,
        task.due_date,
      ],
    );
    const [updateResult] = await connection.execute(
      `UPDATE ai_task_approvals
       SET used_at = CURRENT_TIMESTAMP
       WHERE id = ? AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP`,
      [proposal.id],
    );
    if (updateResult.affectedRows !== 1) {
      const error = new Error("This approval could not be used.");
      error.code = "APPROVAL_REUSED";
      throw error;
    }

    const [taskRows] = await connection.execute(
      `SELECT id, title, description, assignee, status, priority,
              due_date, created_at, updated_at
       FROM tasks
       WHERE id = ? AND user_id = ?`,
      [insertResult.insertId, Number(userId)],
    );
    await connection.commit();

    return {
      task: taskRows[0],
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export {
  APPROVAL_TTL_MS,
  confirmTaskApproval,
  createTaskApproval,
  taskProposalSchema,
};
