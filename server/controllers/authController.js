
// Handles user registration, login, and authenticated profile retrieval.
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pool from '../config/db.js'

const generateToken = user => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '1d'
    }
  )
}

export const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body

    if (!fullName?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required.'
      })
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must contain at least 8 characters.'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    const [existingUsers] = await pool.execute(
      'SELECT id FROM users WHERE email = ?',
      [normalizedEmail]
    )

    if (existingUsers.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.'
      })
    }

    const passwordHash = await bcrypt.hash(password, 12)

    const [result] = await pool.execute(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES (?, ?, ?)`,
      [fullName.trim(), normalizedEmail, passwordHash]
    )

    const user = {
      id: result.insertId,
      email: normalizedEmail,
      role: 'user'
    }

    const token = generateToken(user)

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: {
        id: result.insertId,
        full_name: fullName.trim(),
        email: normalizedEmail,
        role: 'user'
      }
    })
  } catch (error) {
    console.error('Registration error:', error.message)

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.'
      })
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to create account.'
    })
  }
}

export const login = async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    const [users] = await pool.execute(
      `SELECT id, full_name, email, password_hash, role
       FROM users
       WHERE email = ?`,
      [normalizedEmail]
    )

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      })
    }

    const user = users[0]

    const passwordMatch = await bcrypt.compare(
      password,
      user.password_hash
    )

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      })
    }

    const token = generateToken(user)

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role
      }
    })
  } catch (error) {
    console.error('Login error:', error.message)

    return res.status(500).json({
      success: false,
      message: 'Unable to log in.'
    })
  }
}

export const getProfile = async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT id, full_name, email, role, created_at
       FROM users
       WHERE id = ?`,
      [req.user.id]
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
    console.error('Profile error:', error.message)

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve profile.'
    })
  }
}
