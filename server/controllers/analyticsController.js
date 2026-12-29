// Returns aggregated, user-scoped AI monitoring and evaluation analytics.

import * as z from "zod/v4";
import pool from "../config/db.js";
import { ensureMonitoringTables } from "../monitoring/aiMonitoring.js";

const periodSchema = z.enum(["24h", "7d", "30d"]).default("7d");
const paginationSchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const scopeFilter = (req) => {
  if (req.user.role === "admin") {
    return { clause: "", params: [] };
  }
  return { clause: "WHERE user_id = ?", params: [Number(req.user.id)] };
};

const periodClause = (period, alias = "") => {
  const prefix = alias ? `${alias}.` : "";
  if (period === "24h") return `${prefix}created_at >= NOW() - INTERVAL 24 HOUR`;
  if (period === "30d") return `${prefix}created_at >= NOW() - INTERVAL 30 DAY`;
  return `${prefix}created_at >= NOW() - INTERVAL 7 DAY`;
};

const getAiOverview = async (req, res) => {
  try {
    await ensureMonitoringTables();
    const period = periodSchema.parse(req.query.period);
    const scope = scopeFilter(req);
    const periodFilter = periodClause(period);
    const whereParts = [
      periodFilter,
      scope.clause.replace("WHERE ", ""),
    ].filter(Boolean);

    const [rows] = await pool.execute(
      `SELECT
         COUNT(*) AS total_requests,
         SUM(execution_status = 'success') AS successful_requests,
         SUM(execution_status = 'failure') AS failed_requests,
         COALESCE(AVG(total_duration_ms), 0) AS average_duration_ms,
         COALESCE(SUM(total_tokens), 0) AS total_tokens
       FROM ai_execution_logs
       ${whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : ""}`,
      scope.params,
    );

    let evaluationRows = [[{
      evaluation_count: 0,
      average_score: 0,
      passed_count: 0,
    }]];
    if (req.user.role === "admin" || req.user.role === "manager") {
      [evaluationRows] = await pool.execute(
        `SELECT
           COUNT(*) AS evaluation_count,
           COALESCE(AVG(score), 0) AS average_score,
           COALESCE(SUM(passed = 1), 0) AS passed_count
         FROM ai_evaluation_results
         WHERE created_at >= NOW() - INTERVAL 30 DAY`,
      );
    }

    return res.status(200).json({
      overview: rows[0],
      evaluations: evaluationRows[0],
    });
  } catch (error) {
    return res.status(error instanceof z.ZodError ? 400 : 500).json({
      message:
        error instanceof z.ZodError
          ? "Invalid analytics query parameters."
          : "Unable to load AI analytics.",
    });
  }
};

const getAiUsage = async (req, res) => {
  try {
    await ensureMonitoringTables();
    const period = periodSchema.parse(req.query.period);
    const scope = scopeFilter(req);
    const periodFilter = periodClause(period);
    const whereParts = [
      periodFilter,
      scope.clause.replace("WHERE ", ""),
    ].filter(Boolean);

    const [rows] = await pool.execute(
      `SELECT
         DATE(created_at) AS usage_date,
         COUNT(*) AS requests,
         COALESCE(AVG(total_duration_ms), 0) AS average_duration_ms,
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         SUM(execution_status = 'success') AS successful_requests
       FROM ai_execution_logs
       ${whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : ""}
       GROUP BY DATE(created_at)
       ORDER BY usage_date DESC
       LIMIT 30`,
      scope.params,
    );

    return res.status(200).json({ usage: rows });
  } catch (error) {
    return res.status(error instanceof z.ZodError ? 400 : 500).json({
      message:
        error instanceof z.ZodError
          ? "Invalid analytics query parameters."
          : "Unable to load AI usage.",
    });
  }
};

const getAiAgents = async (req, res) => {
  try {
    await ensureMonitoringTables();
    const period = periodSchema.parse(req.query.period);
    const scope = scopeFilter(req);
    const periodFilter = periodClause(period);
    const whereParts = [
      periodFilter,
      scope.clause.replace("WHERE ", ""),
    ].filter(Boolean);

    const [rows] = await pool.execute(
      `SELECT
         COALESCE(selected_agent, 'unknown') AS agent,
         COUNT(*) AS requests,
         SUM(execution_status = 'success') AS successful_requests,
         COALESCE(AVG(total_duration_ms), 0) AS average_duration_ms
       FROM ai_execution_logs
       ${whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : ""}
       GROUP BY COALESCE(selected_agent, 'unknown')
       ORDER BY requests DESC`,
      scope.params,
    );

    return res.status(200).json({ agents: rows });
  } catch (error) {
    return res.status(error instanceof z.ZodError ? 400 : 500).json({
      message:
        error instanceof z.ZodError
          ? "Invalid analytics query parameters."
          : "Unable to load agent analytics.",
    });
  }
};

const getAiEvaluations = async (req, res) => {
  try {
    await ensureMonitoringTables();
    const parsed = paginationSchema.parse(req.query);
    const offset = (parsed.page - 1) * parsed.limit;
    const [rows] = await pool.execute(
      `SELECT
         test_case_identifier, agent_type, evaluation_metric,
         score, passed, evaluation_method, created_at
       FROM ai_evaluation_results
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [parsed.limit, offset],
    );
    const [countRows] = await pool.execute(
      "SELECT COUNT(*) AS total FROM ai_evaluation_results",
    );

    return res.status(200).json({
      evaluations: rows,
      pagination: {
        page: parsed.page,
        limit: parsed.limit,
        total: countRows[0].total,
      },
    });
  } catch (error) {
    return res.status(error instanceof z.ZodError ? 400 : 500).json({
      message:
        error instanceof z.ZodError
          ? "Invalid analytics query parameters."
          : "Unable to load AI evaluations.",
    });
  }
};

export {
  getAiOverview,
  getAiUsage,
  getAiAgents,
  getAiEvaluations,
};
