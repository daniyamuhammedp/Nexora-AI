// Handles conversation and message CRUD operations for authenticated users.

import pool from "../config/db.js";

// Get all conversations for the logged-in user
const getConversations = async (req, res) => {
  try {
    const [conversations] = await pool.execute(
      `SELECT
         c.id,
         c.title,
         c.created_at,
         c.updated_at,
         COUNT(m.id) AS message_count
       FROM conversations c
       LEFT JOIN messages m ON m.conversation_id = c.id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY c.updated_at DESC`,
      [req.user.id]
    );

    res.status(200).json({ conversations });
  } catch (error) {
    console.error("Get conversations error:", error);
    res.status(500).json({ message: "Failed to retrieve conversations." });
  }
};

// Create a new conversation
const createConversation = async (req, res) => {
  try {
    const title = req.body.title?.trim() || "New conversation";

    const [result] = await pool.execute(
      `INSERT INTO conversations (user_id, title)
       VALUES (?, ?)`,
      [req.user.id, title]
    );

    const [rows] = await pool.execute(
      `SELECT id, title, created_at, updated_at
       FROM conversations
       WHERE id = ? AND user_id = ?`,
      [result.insertId, req.user.id]
    );

    res.status(201).json({
      message: "Conversation created successfully.",
      conversation: rows[0],
    });
  } catch (error) {
    console.error("Create conversation error:", error);
    res.status(500).json({ message: "Failed to create conversation." });
  }
};

// Get messages from a conversation owned by the logged-in user
const getMessages = async (req, res) => {
  try {
    const conversationId = req.params.id;

    const [conversations] = await pool.execute(
      `SELECT id FROM conversations
       WHERE id = ? AND user_id = ?`,
      [conversationId, req.user.id]
    );

    if (conversations.length === 0) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    const [messages] = await pool.execute(
      `SELECT id, conversation_id, role, content, created_at
       FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at ASC, id ASC`,
      [conversationId]
    );

    res.status(200).json({ messages });
  } catch (error) {
    console.error("Get messages error:", error);
    res.status(500).json({ message: "Failed to retrieve messages." });
  }
};

// Save a message to a conversation
const createMessage = async (req, res) => {
  try {
    const conversationId = req.params.id;
    const { role, content } = req.body;

    if (!["user", "assistant"].includes(role)) {
      return res.status(400).json({
        message: "Role must be user or assistant.",
      });
    }

    if (typeof content !== "string" || !content.trim()) {
      return res.status(400).json({
        message: "Message content is required.",
      });
    }

    const [conversations] = await pool.execute(
      `SELECT id FROM conversations
       WHERE id = ? AND user_id = ?`,
      [conversationId, req.user.id]
    );

    if (conversations.length === 0) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [result] = await connection.execute(
        `INSERT INTO messages (conversation_id, role, content)
         VALUES (?, ?, ?)`,
        [conversationId, role, content.trim()]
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
         WHERE id = ?`,
        [result.insertId]
      );

      await connection.commit();

      res.status(201).json({
        message: "Message saved successfully.",
        savedMessage: rows[0],
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Create message error:", error);
    res.status(500).json({ message: "Failed to save message." });
  }
};

// Rename a conversation
const renameConversation = async (req, res) => {
  try {
    const title = req.body.title?.trim();

    if (!title) {
      return res.status(400).json({ message: "A title is required." });
    }

    const [result] = await pool.execute(
      `UPDATE conversations
       SET title = ?
       WHERE id = ? AND user_id = ?`,
      [title, req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    res.status(200).json({ message: "Conversation renamed successfully." });
  } catch (error) {
    console.error("Rename conversation error:", error);
    res.status(500).json({ message: "Failed to rename conversation." });
  }
};

// Delete a conversation and its messages
const deleteConversation = async (req, res) => {
  try {
    const [result] = await pool.execute(
      `DELETE FROM conversations
       WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    res.status(200).json({ message: "Conversation deleted successfully." });
  } catch (error) {
    console.error("Delete conversation error:", error);
    res.status(500).json({ message: "Failed to delete conversation." });
  }
};

export {
  getConversations,
  createConversation,
  getMessages,
  createMessage,
  renameConversation,
  deleteConversation,
};