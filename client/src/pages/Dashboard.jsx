/* Displays authenticated workspace data and service health. */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Files, MessageSquare, ListTodo, Bot, Plus, Clock3, FileText,
  CheckCircle2, CircleHelp, ArrowUpRight
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'
import api from '../services/api'
import { useAuth } from '../context/useAuth'

const getTime = value => {
  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

const formatRelativeTime = value => {
  const timestamp = getTime(value)
  if (!timestamp) return 'Date unavailable'

  const minutes = Math.round((timestamp - Date.now()) / 60000)
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute')
  if (Math.abs(minutes) < 1440) return formatter.format(Math.round(minutes / 60), 'hour')
  return formatter.format(Math.round(minutes / 1440), 'day')
}

const requireArray = (value, label) => {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid ${label} response from server.`)
  }
  return value
}

const buildActivityChart = (period, conversations, tasks) => {
  const bucketCount = period === 'week' ? 7 : 4
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const start = new Date(today)
    if (period === 'week') {
      start.setDate(today.getDate() - (bucketCount - index - 1))
    } else {
      start.setDate(today.getDate() - ((bucketCount - index) * 7) + 1)
    }

    return {
      start: start.getTime(),
      end: period === 'week'
        ? start.getTime() + 86400000
        : start.getTime() + 7 * 86400000,
      label: period === 'week'
        ? start.toLocaleDateString(undefined, { weekday: 'short' })
        : `Week ${index + 1}`,
      conversations: 0,
      tasks: 0
    }
  })

  conversations.forEach(conversation => {
    const time = getTime(conversation.updated_at || conversation.created_at)
    const bucket = buckets.find(item => time >= item.start && time < item.end)
    if (bucket) bucket.conversations += 1
  })

  tasks.forEach(task => {
    const time = getTime(task.created_at)
    const bucket = buckets.find(item => time >= item.start && time < item.end)
    if (bucket) bucket.tasks += 1
  })

  return buckets
}

function StatCard({ title, value, icon: Icon, color }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
          <Icon size={21} />
        </div>
        <ArrowUpRight size={17} className="text-muted" aria-hidden="true" />
      </div>
      <p className="mt-5 text-sm text-muted">{title}</p>
      <h3 className="mt-2 text-2xl font-bold tracking-tight text-foreground">{value}</h3>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [period, setPeriod] = useState('week')
  const [data, setData] = useState({
    documents: [],
    conversations: [],
    tasks: [],
    agents: []
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [health, setHealth] = useState({ loading: true, server: 'Checking', database: 'Checking' })

  useEffect(() => {
    let active = true

    const loadDashboard = async () => {
      try {
        const [documentsResponse, conversationsResponse, tasksResponse, agentsResponse] = await Promise.all([
          api.get('/documents'),
          api.get('/conversations'),
          api.get('/tasks'),
          api.get('/agents')
        ])

        if (!active) return
        setData({
          documents: requireArray(documentsResponse.data.documents, 'documents'),
          conversations: requireArray(conversationsResponse.data.conversations, 'conversations'),
          tasks: requireArray(tasksResponse.data.tasks, 'tasks'),
          agents: requireArray(agentsResponse.data.agents, 'agents')
        })
        setError('')
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || requestError.message || 'Workspace data could not be loaded.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    const loadHealth = async () => {
      try {
        const { data: healthData } = await api.get('/health')
        if (active) {
          setHealth({
            loading: false,
            server: healthData.server || 'Unknown',
            database: healthData.database || 'Unknown'
          })
        }
      } catch (requestError) {
        if (active) {
          const healthData = requestError.response?.data
          setHealth({
            loading: false,
            server: healthData?.server || 'Unavailable',
            database: healthData?.database || 'Unavailable'
          })
        }
      }
    }

    loadDashboard()
    loadHealth()
    return () => { active = false }
  }, [])

  const chartData = useMemo(
    () => buildActivityChart(period, data.conversations, data.tasks),
    [period, data.conversations, data.tasks]
  )

  const completedTasks = data.tasks.filter(task =>
    String(task.status || '').toLowerCase() === 'completed'
  ).length
  const activeAgents = data.agents.filter(agent =>
    String(agent.status || '').toLowerCase() === 'active'
  ).length

  const recentConversations = [...data.conversations]
    .sort((a, b) => getTime(b.updated_at) - getTime(a.updated_at))
    .slice(0, 5)

  const recentActivity = [
    ...data.documents.map(item => ({
      title: item.original_name || item.name,
      description: 'Document added',
      date: item.created_at,
      icon: FileText,
      color: 'text-blue-600 bg-blue-50'
    })),
    ...data.tasks.map(item => ({
      title: item.title,
      description: 'Task created',
      date: item.created_at,
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50'
    })),
    ...data.conversations.map(item => ({
      title: item.title,
      description: 'Conversation updated',
      date: item.updated_at || item.created_at,
      icon: MessageSquare,
      color: 'text-brand-600 bg-brand-50'
    }))
  ].sort((a, b) => getTime(b.date) - getTime(a.date)).slice(0, 5)

  const welcomeName = user?.full_name?.trim().split(/\s+/)[0] || 'there'
  const currentDate = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{currentDate}</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            Welcome back, {welcomeName}
          </h1>
          <p className="mt-2 text-sm text-muted">A live view of your workspace.</p>
        </div>
        <Link
          to="/ai-workspace"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700"
        >
          <Plus size={19} />
          New Conversation
        </Link>
      </section>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => window.location.reload()} className="font-semibold underline">Reload</button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Documents" value={loading ? '—' : data.documents.length} icon={Files} color="bg-blue-50 text-blue-600" />
        <StatCard title="Conversations" value={loading ? '—' : data.conversations.length} icon={MessageSquare} color="bg-brand-50 text-brand-600" />
        <StatCard title="Tasks completed" value={loading ? '—' : completedTasks} icon={ListTodo} color="bg-emerald-50 text-emerald-600" />
        <StatCard title="Active agents" value={loading ? '—' : activeAgents} icon={Bot} color="bg-amber-50 text-amber-600" />
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="rounded-2xl border border-border bg-white p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-foreground">Workspace activity</h2>
              <p className="mt-1 text-xs text-muted">Conversations updated and tasks created</p>
            </div>
            <select
              aria-label="Activity time period"
              value={period}
              onChange={event => setPeriod(event.target.value)}
              className="rounded-lg border border-border bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
            >
              <option value="week">Last 7 days</option>
              <option value="month">Last 4 weeks</option>
            </select>
          </div>
          <div className="mt-6 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="workspaceActivity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5146c7" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#5146c7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E7E8EF" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#9295A6', fontSize: 12 }} dy={10} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#9295A6', fontSize: 12 }} width={35} />
                <Tooltip />
                <Area type="monotone" dataKey="conversations" name="Conversations" stroke="#5146c7" strokeWidth={2.5} fill="url(#workspaceActivity)" />
                <Area type="monotone" dataKey="tasks" name="Tasks created" stroke="#38a3d1" strokeWidth={2.5} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Backend status</h2>
            <span className={`h-2.5 w-2.5 rounded-full ${health.database === 'connected' ? 'bg-emerald-500' : health.loading ? 'bg-amber-400' : 'bg-red-500'}`} />
          </div>
          <p className="mt-1 text-xs text-muted">Live status from the API health check</p>
          <div className="mt-5 divide-y divide-border">
            {[
              ['API server', health.server],
              ['Database', health.database]
            ].map(([label, status]) => (
              <div key={label} className="flex items-center justify-between py-4">
                <span className="text-sm text-slate-600">{label}</span>
                <span className={`text-xs font-semibold ${status === 'connected' || status === 'running' ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {status}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">
            <CircleHelp size={15} className="mt-0.5 shrink-0" />
            AI provider and vector-store health are not included in this check.
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="overflow-hidden rounded-2xl border border-border bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-border p-5">
            <div>
              <h2 className="font-semibold text-foreground">Recent conversations</h2>
              <p className="mt-1 text-xs text-muted">Your latest saved AI conversations</p>
            </div>
            <Link to="/ai-workspace" className="text-xs font-semibold text-brand-600 hover:text-brand-700">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <thead className="bg-background text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Conversation</th>
                  <th className="px-5 py-3 font-medium">Messages</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody>
                {recentConversations.map(conversation => (
                  <tr key={conversation.id} className="border-t border-border odd:bg-white even:bg-slate-50/70">
                    <td className="px-5 py-4 text-sm font-medium text-foreground">{conversation.title}</td>
                    <td className="px-5 py-4 text-xs text-slate-600">{conversation.message_count ?? '—'}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-muted">{formatRelativeTime(conversation.updated_at)}</td>
                  </tr>
                ))}
                {!loading && recentConversations.length === 0 && (
                  <tr><td colSpan="3" className="px-5 py-10 text-center text-sm text-muted">No conversations yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-white p-5">
          <h2 className="font-semibold text-foreground">Recent activity</h2>
          <p className="mt-1 text-xs text-muted">Latest saved workspace changes</p>
          <div className="mt-5 space-y-4">
            {recentActivity.map((item, index) => {
              const Icon = item.icon
              return (
                <div key={`${item.description}-${item.title}-${index}`} className="flex min-w-0 gap-3">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.color}`}>
                    <Icon size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="mt-1 text-xs text-muted">{item.description}</p>
                    <p className="mt-2 flex items-center gap-1 text-[10px] text-muted">
                      <Clock3 size={11} /> {formatRelativeTime(item.date)}
                    </p>
                  </div>
                </div>
              )
            })}
            {!loading && recentActivity.length === 0 && (
              <p className="py-5 text-sm text-muted">No recent workspace activity.</p>
            )}
          </div>
        </div>
      </section>

      <footer className="pb-2 text-center text-[11px] text-muted">
        Nexora AI · Enterprise Intelligence Platform
      </footer>
    </div>
  )
}
