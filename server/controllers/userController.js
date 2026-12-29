// Handles protected user listing and individual user profile retrieval.
import pool from '../config/db.js'

// Admin can view all registered users.
export const getAllUsers = async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT id, full_name, email, role, created_at
       FROM users
       ORDER BY created_at DESC`
    )

    return res.status(200).json({
      success: true,
      count: users.length,
      users
    })
  } catch (error) {
    console.error('Get users error:', error.message)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve users.'
    })
  }
}

// Admin can view any user; a normal user can view only their own profile.
export const getUserById = async (req, res) => {
  try {
    const requestedId = Number(req.params.id)

    if (!Number.isInteger(requestedId) || requestedId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.'
      })
    }

    const isAdmin = req.user.role === 'admin'
    const isOwnProfile = req.user.id === requestedId

    if (!isAdmin && !isOwnProfile) {
      return res.status(403).json({
        success: false,
        message: 'You can only access your own profile.'
      })
    }

    const [users] = await pool.execute(
      `SELECT id, full_name, email, role, created_at
       FROM users
       WHERE id = ?`,
      [requestedId]
    )

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      })
    }

    return res.status(200).json({
      success: true,
      user: users[0]
    })
  } catch (error) {
    console.error('Get user error:', error.message)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve user.'
    })
  }
}

// Admin and managers can access the user overview.
export const getUserOverview = async (req, res) => {
  try {
    const [result] = await pool.execute(
      `SELECT
         COUNT(*) AS total_users,
         SUM(role = 'admin') AS admins,
         SUM(role = 'manager') AS managers,
         SUM(role = 'user') AS regular_users
       FROM users`
    )

    return res.status(200).json({
      success: true,
      overview: result[0]
    })
  } catch (error) {
    console.error('User overview error:', error.message)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve user overview.'
    })
  }
}