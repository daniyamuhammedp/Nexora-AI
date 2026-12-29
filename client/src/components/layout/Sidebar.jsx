
/* Provides responsive navigation, scrollable sidebar, user information, and logout functionality for Nexora AI. */

import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'

import {
  LayoutDashboard,
  Bot,
  Database,
  CheckSquare,
  Workflow,
  Plug,
  ChartNoAxesCombined,
  Settings,
  CircleHelp,
  Sparkles,
  LogOut,
  UserRound,
  X
} from 'lucide-react'

const workspaceLinks = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'AI Workspace', path: '/ai-workspace', icon: Bot },
  { label: 'Knowledge Base', path: '/knowledge-base', icon: Database },
  { label: 'Tasks', path: '/tasks', icon: CheckSquare }
]

const managementLinks = [
  { label: 'AI Agents', path: '/agents', icon: Workflow },
  { label: 'Integrations', path: '/integrations', icon: Plug },
  { label: 'Analytics', path: '/analytics', icon: ChartNoAxesCombined }
]

function Sidebar({ isOpen = false, onClose = () => {} }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [helpOpen, setHelpOpen] = useState(false)
  const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL

  const renderLinks = (links) =>
    links.map(({ label, path, icon: Icon }) => (
      <NavLink
        key={path}
        to={path}
        end={path === '/'}
        onClick={onClose}
        className={({ isActive }) =>
          `flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
            isActive
              ? 'bg-purple-100 text-primary'
              : 'text-gray-500 hover:bg-gray-100 hover:text-foreground'
          }`
        }
      >
        <Icon size={19} className="shrink-0" />
        <span>{label}</span>
      </NavLink>
    ))

  const handleLogout = () => {
    logout()
    onClose()
    navigate('/login', { replace: true })
  }

  return (
    <>
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(85vw,270px)] flex-col overflow-y-auto overscroll-contain border-r border-border bg-white px-4 py-5 shadow-xl transition-transform duration-300 ease-in-out lg:z-30 lg:w-[250px] lg:translate-x-0 lg:shadow-none ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      {/* Brand */}
      <div className="mb-8 flex shrink-0 items-center justify-between gap-3 px-2">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
            <Sparkles size={22} />
          </div>

          <div>
            <h1 className="text-lg font-bold text-foreground">
              Nexora AI
            </h1>
            <p className="text-xs text-muted">
              Intelligent Workspace
            </p>
          </div>
        </div>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden"
        >
          <X size={20} />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 space-y-7">
        <section>
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Workspace
          </p>

          <nav className="space-y-1">
            {renderLinks(workspaceLinks)}
          </nav>
        </section>

        <section>
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Management
          </p>

          <nav className="space-y-1">
            {renderLinks(managementLinks)}
          </nav>
        </section>

        <section>
          <NavLink
            to="/settings"
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                isActive
                  ? 'bg-purple-100 text-primary'
                  : 'text-gray-500 hover:bg-gray-100 hover:text-foreground'
              }`
            }
          >
            <Settings size={19} className="shrink-0" />
            Settings
          </NavLink>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-gray-500 transition hover:bg-gray-100 hover:text-foreground"
          >
            <CircleHelp size={19} className="shrink-0" />
            Help & Support
          </button>
        </section>
      </div>

      {/* Bottom Section */}
      <div className="mt-7 shrink-0 space-y-3 border-t border-border pt-5">
        {/* User Information */}
        <div className="flex items-center gap-3 rounded-xl border border-border p-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-100 text-primary">
            <UserRound size={20} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {user?.full_name || 'Nexora User'}
            </p>

            <p className="text-xs capitalize text-muted">
              {user?.role || 'User'}
            </p>
          </div>
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-red-500 transition hover:bg-red-50 hover:text-red-600"
        >
          <LogOut size={19} />
          Logout
        </button>

        {/* Upgrade Card */}
        <div className="rounded-xl bg-purple-50 p-4">
          <Sparkles size={19} className="text-primary" />

          <p className="mt-2 text-sm font-semibold text-foreground">
            Nexora Pro
          </p>

          <p className="mt-1 text-xs leading-5 text-muted">
            Unlock more AI capabilities for your workspace.
          </p>
        </div>
      </div>

    </aside>

    {helpOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-dialog-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="support-dialog-title" className="text-lg font-bold text-foreground">Help & Support</h2>
              <button
                type="button"
                aria-label="Close help dialog"
                onClick={() => setHelpOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={19} />
              </button>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">
              For account or workspace assistance, contact your workspace administrator.
            </p>
            {supportEmail ? (
              <a
                href={`mailto:${supportEmail}`}
                className="mt-5 block rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-700"
              >
                Email support
              </a>
            ) : (
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                A support email address has not been configured for this installation.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setHelpOpen(false)
                navigate('/settings')
                onClose()
              }}
              className="mt-3 w-full rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-slate-50"
            >
              Open settings
            </button>
          </section>
        </div>
      )}
    </>
  )
}

export default Sidebar
