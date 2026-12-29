// Handles agent creation, retrieval, updating and deletion for authenticated users.

import pool from "../config/db.js";

// Get all agents
const getAgents = async (req, res) => {
  try {
    const [agents] = await pool.execute(
      `SELECT id, name, description, agent_type, status,
              configuration, created_at, updated_at
       FROM agents
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    const formattedAgents = agents.map((agent) => ({
      ...agent,
      configuration:
        typeof agent.configuration === "string"
          ? JSON.parse(agent.configuration)
          : agent.configuration,
    }));

    res.status(200).json({ agents: formattedAgents });
  } catch (error) {
    console.error("Get agents error:", error);
    res.status(500).json({ message: "Failed to retrieve agents." });
  }
};

// Create an agent
const createAgent = async (req, res) => {
  try {
    const {
      name,
      description = "",
      agent_type = "General",
      status = "active",
      configuration = {},
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ message: "Agent name is required." });
    }

    const validStatuses = ["active", "paused", "inactive"];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid agent status." });
    }

    const [result] = await pool.execute(
      `INSERT INTO agents
       (user_id, name, description, agent_type, status, configuration)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        name.trim(),
        description,
        agent_type,
        status,
        JSON.stringify(configuration),
      ]
    );

    res.status(201).json({
      message: "Agent created successfully.",
      agent: {
        id: result.insertId,
        name: name.trim(),
        description,
        agent_type,
        status,
        configuration,
      },
    });
  } catch (error) {
    console.error("Create agent error:", error);
    res.status(500).json({ message: "Failed to create agent." });
  }
};

// Update an agent
const updateAgent = async (req, res) => {
  try {
    const { name, description, agent_type, status, configuration } = req.body;

    const validStatuses = ["active", "paused", "inactive"];

    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid agent status." });
    }

    const [existing] = await pool.execute(
      `SELECT id FROM agents WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ message: "Agent not found." });
    }

    await pool.execute(
      `UPDATE agents SET
       name = COALESCE(?, name),
       description = COALESCE(?, description),
       agent_type = COALESCE(?, agent_type),
       status = COALESCE(?, status),
       configuration = COALESCE(?, configuration)
       WHERE id = ? AND user_id = ?`,
      [
        name?.trim() || null,
        description ?? null,
        agent_type ?? null,
        status ?? null,
        configuration !== undefined ? JSON.stringify(configuration) : null,
        req.params.id,
        req.user.id,
      ]
    );

    res.status(200).json({ message: "Agent updated successfully." });
  } catch (error) {
    console.error("Update agent error:", error);
    res.status(500).json({ message: "Failed to update agent." });
  }
};

// Delete an agent
const deleteAgent = async (req, res) => {
  try {
    const [result] = await pool.execute(
      `DELETE FROM agents WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Agent not found." });
    }

    res.status(200).json({ message: "Agent deleted successfully." });
  } catch (error) {
    console.error("Delete agent error:", error);
    res.status(500).json({ message: "Failed to delete agent." });
  }
};

export {
  getAgents,
  createAgent,
  updateAgent,
  deleteAgent,
};