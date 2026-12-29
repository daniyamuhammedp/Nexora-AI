// Handles task creation, retrieval, updates and deletion for authenticated users.
import pool from '../config/db.js'

// Retrieve all tasks belonging to the logged-in user.
export const getTasks = async (req, res) => {
    try {
        const [tasks] = await pool.execute(
            `SELECT * FROM tasks
       WHERE user_id = ?
       ORDER BY created_at DESC`,
            [req.user.id]
        )

        res.status(200).json({
            success: true,
            count: tasks.length,
            tasks
        })
    } catch (error) {
        console.error('Get tasks error:', error.message)

        res.status(500).json({
            success: false,
            message: 'Unable to retrieve tasks.'
        })
    }
}

// Create a new task.
export const createTask = async (req, res) => {
    try {
        const {
            title,
            description,
            assignee,
            status,
            priority,
            due_date
        } = req.body

        if (!title?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Task title is required.'
            })
        }

        const [result] = await pool.execute(
            `INSERT INTO tasks
   (user_id, title, description, assignee, status, priority, due_date)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                req.user.id,
                title.trim(),
                description || null,
                assignee || null,
                status || 'todo',
                priority || 'medium',
                due_date || null
            ]
        )

        const [tasks] = await pool.execute(
            'SELECT * FROM tasks WHERE id = ? AND user_id = ?',
            [result.insertId, req.user.id]
        )

        res.status(201).json({
            success: true,
            message: 'Task created successfully.',
            task: tasks[0]
        })
    } catch (error) {
        console.error('Create task error:', error.message)

        res.status(500).json({
            success: false,
            message: 'Unable to create task.'
        })
    }
}

// Update a task owned by the logged-in user.
export const updateTask = async (req, res) => {
    try {
        const { id } = req.params
        const {
            title,
            description,
            assignee,
            status,
            priority,
            due_date
        } = req.body

        if (!title?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Task title is required.'
            })
        }

        const [result] = await pool.execute(
            `UPDATE tasks
   SET title = ?, description = ?, assignee = ?, status = ?,
       priority = ?, due_date = ?
   WHERE id = ? AND user_id = ?`,
            [
                title.trim(),
                description || null,
                assignee || null,
                status || 'todo',
                priority || 'medium',
                due_date || null,
                id,
                req.user.id
            ]
        )

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Task not found.'
            })
        }

        const [tasks] = await pool.execute(
            'SELECT * FROM tasks WHERE id = ? AND user_id = ?',
            [id, req.user.id]
        )

        res.status(200).json({
            success: true,
            message: 'Task updated successfully.',
            task: tasks[0]
        })
    } catch (error) {
        console.error('Update task error:', error.message)

        res.status(500).json({
            success: false,
            message: 'Unable to update task.'
        })
    }
}

// Delete a task owned by the logged-in user.
export const deleteTask = async (req, res) => {
    try {
        const [result] = await pool.execute(
            'DELETE FROM tasks WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        )

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Task not found.'
            })
        }

        res.status(200).json({
            success: true,
            message: 'Task deleted successfully.'
        })
    } catch (error) {
        console.error('Delete task error:', error.message)

        res.status(500).json({
            success: false,
            message: 'Unable to delete task.'
        })
    }
}