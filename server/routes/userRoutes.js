// Defines protected user endpoints with role-based access permissions.
import express from 'express'
import { protect, authorizeRoles } from '../middleware/authMiddleware.js'

import {
  getAllUsers,
  getUserById,
  getUserOverview
} from '../controllers/userController.js'

const router = express.Router()

// All routes in this file require a valid JWT.
router.use(protect)

// Admin-only endpoint.
router.get('/', authorizeRoles('admin'), getAllUsers)

// Admin and manager endpoint.
router.get('/overview', authorizeRoles('admin', 'manager'), getUserOverview)

// Admin can view any user; users can view their own profile.
router.get('/:id', getUserById)

export default router