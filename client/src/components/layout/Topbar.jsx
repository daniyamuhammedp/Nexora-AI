
/* Provides responsive workspace navigation, search, notifications, and authenticated user information. */

import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Search,
  Bell,
  Menu
} from 'lucide-react'

import { useAuth } from '../../context/useAuth'

const pageTitles = {
  '/': 'Dashboard',
  '/ai-workspace': 'AI Workspace',
  '/knowledge-base': 'Knowledge Base',
  '/tasks': 'Tasks',
  '/agents': 'AI Agents',
  '/integrations': 'Integrations',
  '/analytics': 'Analytics',
  '/settings': 'Settings'
}

const searchablePages = Object.entries(pageTitles).map(([path, title]) => ({ path, title }))

export default function Topbar({ onMenuClick }) {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const currentPage = pageTitles[location.pathname] || 'Workspace'
  const searchResults = search.trim()
    ? searchablePages.filter(page => page.title.toLowerCase().includes(search.trim().toLowerCase()))
    : []

  const openPage = path => {
    navigate(path)
    setSearch('')
    setSearchOpen(false)
  }

  const handleSearchSubmit = event => {
    event.preventDefault()
    if (searchResults[0]) openPage(searchResults[0].path)
  }

  const initials = (user?.full_name || 'Nexora User')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('')

  return (
    <header className="sticky top-0 z-20 flex h-[64px] min-w-0 items-center justify-between gap-3 border-b border-border bg-white/95 px-3 backdrop-blur sm:h-[72px] sm:px-5 lg:px-8">

      {/* Left Section */}
      <div className="flex min-w-0 items-center gap-3">
        {/* Mobile navigation button */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-gray-600 transition hover:bg-gray-100 lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div className="min-w-0">
          <p className="hidden text-xs text-muted sm:block">
            Workspace / {currentPage}
          </p>

          <h2 className="truncate text-sm font-semibold text-foreground sm:mt-1 sm:text-base">
            {currentPage}
          </h2>
        </div>
      </div>

      {/* Right Section */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-3">

        {/* Search */}
        <div className="relative hidden md:block">
          <form onSubmit={handleSearchSubmit} className="flex h-10 w-48 items-center gap-2 rounded-xl border border-border bg-background px-3 xl:w-64">
            <Search size={17} className="shrink-0 text-muted" />
            <input
              type="search"
              value={search}
              onChange={event => {
                setSearch(event.target.value)
                setSearchOpen(true)
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="Search pages..."
              aria-label="Search workspace pages"
              aria-expanded={searchOpen}
              className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-muted"
            />
            <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted">Enter</kbd>
          </form>
          {searchOpen && search.trim() && (
            <div className="absolute right-0 top-12 z-30 w-64 overflow-hidden rounded-xl border border-border bg-white p-2 shadow-lg">
              {searchResults.length ? searchResults.map(page => (
                <button
                  type="button"
                  key={page.path}
                  onClick={() => openPage(page.path)}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-brand-50"
                >
                  {page.title}
                </button>
              )) : (
                <p className="px-3 py-2 text-sm text-muted">No matching page found.</p>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="mt-1 w-full border-t border-border px-3 pt-2 text-left text-xs text-muted hover:text-foreground"
              >
                Close search results
              </button>
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            onClick={() => setNotificationsOpen(open => !open)}
            className="rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100"
          >
            <Bell size={19} />
          </button>
          {notificationsOpen && (
            <div className="absolute right-0 top-12 z-30 w-72 rounded-xl border border-border bg-white p-4 shadow-lg">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
                <button type="button" onClick={() => setNotificationsOpen(false)} className="text-xs text-muted hover:text-foreground">
                  Close
                </button>
              </div>
              <p className="mt-3 text-sm text-muted">Notifications are not configured yet.</p>
            </div>
          )}
        </div>

        {/* User Profile */}
        <Link to="/settings" aria-label="Open account settings" className="flex min-w-0 items-center gap-2 rounded-xl px-1.5 py-1.5 transition hover:bg-slate-100 sm:gap-3 sm:px-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-600">
            {initials}
          </div>

          <div className="hidden min-w-0 text-left sm:block">
            <p className="max-w-[130px] truncate text-xs font-semibold text-foreground">
              {user?.full_name || 'Nexora User'}
            </p>

            <p className="text-[10px] capitalize text-muted">
              {user?.role || 'User'}
            </p>
          </div>

        </Link>
      </div>
    </header>
  )
}
