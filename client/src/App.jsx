
/* Defines responsive application layout, navigation, authentication pages, and protected workspace routes. */

import { useState } from 'react'
import { Routes, Route, Navigate, Outlet } from 'react-router-dom'

import Sidebar from './components/layout/Sidebar'
import Topbar from './components/layout/Topbar'

import Dashboard from './pages/Dashboard'
import AIWorkspace from './pages/AIWorkspace'
import KnowledgeBase from './pages/KnowledgeBase'
import Tasks from './pages/Tasks'
import Agents from './pages/Agents'
import Integrations from './pages/Integrations'
import Analytics from './pages/Analytics'
import Settings from './pages/Settings'

import Login from './pages/Login'
import Register from './pages/Register'

import ProtectedRoute from './components/common/ProtectedRoute'
import PublicRoute from './components/common/PublicRoute'

// Shared responsive layout for authenticated workspace pages.
function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const openSidebar = () => setSidebarOpen(true)
  const closeSidebar = () => setSidebarOpen(false)

  return (
    <div className="min-h-dvh min-w-0 bg-background">

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeSidebar}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* Responsive Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
      />

      {/* Main Application Area */}
      <main className="min-h-dvh min-w-0 lg:ml-[250px]">

        {/* Top Navigation */}
        <Topbar onMenuClick={openSidebar} />

        {/* Page Content */}
        <div className="mx-auto w-full min-w-0 max-w-[1600px] p-4 sm:p-5 md:p-6 xl:p-8">
          <Outlet />
        </div>

      </main>
    </div>
  )
}

// Defines public and protected application routes.
function App() {
  return (
    <Routes>

      {/* Public Authentication Routes */}
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      {/* Protected Workspace Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>

          <Route path="/" element={<Dashboard />} />
          <Route path="/ai-workspace" element={<AIWorkspace />} />
          <Route path="/knowledge-base" element={<KnowledgeBase />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/agents" element={<Agents />} />
          <Route path="/integrations" element={<Integrations />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/settings" element={<Settings />} />

        </Route>
      </Route>

      {/* Redirect Unknown Routes */}
      <Route path="*" element={<Navigate to="/" replace />} />

    </Routes>
  )
}

export default App
