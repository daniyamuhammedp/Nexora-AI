
// Starts the Nexora AI Express server and registers backend API routes.
import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import pool from './config/db.js'
import authRoutes from './routes/authRoutes.js'
import userRoutes from './routes/userRoutes.js'
import taskRoutes from './routes/taskRoutes.js'
import documentRoutes from './routes/documentRoutes.js'
import conversationRoutes from './routes/conversationRoutes.js'
import agentRoutes from './routes/agentRoutes.js'
import aiRoutes from './routes/aiRoutes.js'
import analyticsRoutes from './routes/analyticsRoutes.js'
import { protect } from './middleware/authMiddleware.js'
import { checkChromaConnection } from './ai/vectorStore.js'

dotenv.config()

const app = express()

if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET is required in production.')
}

const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CLIENT_URL || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
])

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true)
      return
    }
    callback(null, false)
  },
  credentials: true,
}))

app.use(express.json({ limit: '1mb' }))

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Nexora AI API.'
  })
})

app.get('/api/health', async (req, res) => {
  try {
    await pool.execute('SELECT 1')

    res.status(200).json({
      success: true,
      server: 'running',
      database: 'connected'
    })
  } catch (error) {
    console.error('Database health check failed:', error.message)

    res.status(503).json({
      success: false,
      server: 'running',
      database: 'disconnected'
    })
  }
})

app.get('/api/health/chroma', protect, async (req, res) => {
  try {
    await checkChromaConnection()

    res.status(200).json({
      success: true,
      chroma: 'connected'
    })
  } catch {
    console.error('ChromaDB health check failed.')

    res.status(503).json({
      success: false,
      chroma: 'unavailable',
      message: 'ChromaDB is unavailable.'
    })
  }
})

app.use('/api/auth', authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/tasks', taskRoutes)
app.use('/api/documents', documentRoutes)
app.use("/api/conversations", conversationRoutes);
app.use('/api/agents', agentRoutes)
app.use("/api/ai", aiRoutes);
app.use("/api/analytics", analyticsRoutes);

app.use((error, req, res, next) => {
  if (error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      message: 'The uploaded file exceeds the 10 MB limit.'
    })
  }

  if (error?.message === 'Only PDF and TXT files are allowed.') {
    return res.status(400).json({
      success: false,
      message: error.message
    })
  }

  return next(error)
})

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found.'
  })
})

// Starts the Express server.
const PORT = Number(process.env.PORT) || 5000;

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;
