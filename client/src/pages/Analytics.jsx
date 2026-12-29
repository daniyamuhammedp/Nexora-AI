/* Displays analytics derived from the authenticated user's workspace data. */
import { useEffect, useMemo, useState } from 'react'
import {
  MessageSquare, FileText, CheckSquare, Bot, CalendarDays,
  Clock3, Zap, Activity
} from 'lucide-react'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell
} from 'recharts'
import api from '../services/api'

const COLORS = ['#15966b', '#5146c7', '#d99526']

const getTime = value => {
  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

const buildActivityData = (period, conversations, tasks) => {
  const count = period === 'Weekly' ? 7 : 4
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const buckets = Array.from({ length: count }, (_, index) => {
    const start = new Date(today)
    if (period === 'Weekly') {
      start.setDate(today.getDate() - (count - index - 1))
    } else {
      start.setDate(today.getDate() - ((count - index) * 7) + 1)
    }

    return {
      start: start.getTime(),
      end: start.getTime() + (period === 'Weekly' ? 86400000 : 7 * 86400000),
      day: period === 'Weekly'
        ? start.toLocaleDateString(undefined, { weekday: 'short' })
        : `Week ${index + 1}`,
      chats: 0,
      tasks: 0
    }
  })

  conversations.forEach(conversation => {
    const timestamp = getTime(conversation.updated_at || conversation.created_at)
    const bucket = buckets.find(item => timestamp >= item.start && timestamp < item.end)
    if (bucket) bucket.chats += 1
  })

  tasks.forEach(task => {
    const timestamp = getTime(task.created_at)
    const bucket = buckets.find(item => timestamp >= item.start && timestamp < item.end)
    if (bucket) bucket.tasks += 1
  })

  return buckets
}

const getStatusCategory = status => {
  const value = String(status || '').toLowerCase()
  if (value === 'completed') return 'Completed'
  if (value === 'in progress' || value === 'review') return 'In Progress'
  return 'Pending'
}

const relativeTime = value => {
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

export default function Analytics() {
  const [period, setPeriod] = useState('Weekly')
  const [data, setData] = useState({
    conversations: [],
    documents: [],
    tasks: [],
    agents: [],
    aiOverview: null,
    aiUsage: [],
    aiAgents: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    const loadAnalytics = async () => {
      try {
        const [
          conversationsResponse,
          documentsResponse,
          tasksResponse,
          agentsResponse,
          aiOverviewResponse,
          aiUsageResponse,
          aiAgentsResponse
        ] = await Promise.all([
          api.get('/conversations'),
          api.get('/documents'),
          api.get('/tasks'),
          api.get('/agents'),
          api.get('/analytics/ai/overview?period=7d'),
          api.get('/analytics/ai/usage?period=7d'),
          api.get('/analytics/ai/agents?period=7d')
        ])

        if (active) {
          setData({
            conversations: requireArray(conversationsResponse.data.conversations, 'conversations'),
            documents: requireArray(documentsResponse.data.documents, 'documents'),
            tasks: requireArray(tasksResponse.data.tasks, 'tasks'),
            agents: requireArray(agentsResponse.data.agents, 'agents'),
            aiOverview: aiOverviewResponse.data.overview,
            aiUsage: requireArray(aiUsageResponse.data.usage, 'AI usage'),
            aiAgents: requireArray(aiAgentsResponse.data.agents, 'AI agents')
          })
          setError('')
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || requestError.message || 'Analytics data could not be loaded.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadAnalytics()
    return () => { active = false }
  }, [])

  const chartData = useMemo(
    () => buildActivityData(period, data.conversations, data.tasks),
    [period, data.conversations, data.tasks]
  )

  const taskDistribution = useMemo(() => {
    const counts = { Completed: 0, 'In Progress': 0, Pending: 0 }
    data.tasks.forEach(task => { counts[getStatusCategory(task.status)] += 1 })
    return Object.entries(counts).map(([name, value]) => ({ name, value }))
  }, [data.tasks])

  const activeAgents = data.agents.filter(agent => String(agent.status).toLowerCase() === 'active').length
  const completedTasks = taskDistribution.find(item => item.name === 'Completed')?.value || 0
  const completionRate = data.tasks.length
    ? `${Math.round((completedTasks / data.tasks.length) * 100)}%`
    : '—'
  const activityCount = chartData.reduce((sum, item) => sum + item.chats + item.tasks, 0)

  const recentActivity = [
    ...data.conversations.map(item => ({
      title: item.title,
      description: 'Conversation updated',
      date: item.updated_at || item.created_at,
      icon: MessageSquare
    })),
    ...data.documents.map(item => ({
      title: item.original_name || item.name,
      description: 'Document added',
      date: item.created_at,
      icon: FileText
    })),
    ...data.tasks.map(item => ({
      title: item.title,
      description: `Task ${String(item.status || 'created').toLowerCase()}`,
      date: item.created_at,
      icon: CheckSquare
    }))
  ].sort((a, b) => getTime(b.date) - getTime(a.date)).slice(0, 5)

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="mt-1 text-sm text-gray-500">A live summary of saved workspace activity.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5">
          <CalendarDays size={17} className="text-gray-400" />
          <select
            aria-label="Analytics time period"
            value={period}
            onChange={event => setPeriod(event.target.value)}
            className="bg-transparent text-sm font-medium text-gray-700 outline-none"
          >
            <option>Weekly</option>
            <option>Monthly</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Conversations', value: data.conversations.length, icon: MessageSquare, color: 'text-brand-600', bg: 'bg-brand-50' },
          { label: 'Documents', value: data.documents.length, icon: FileText, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Tasks completed', value: completedTasks, icon: CheckSquare, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Active agents', value: activeAgents, icon: Bot, color: 'text-amber-600', bg: 'bg-amber-50' }
        ].map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className={`rounded-xl p-3 ${stat.bg} ${stat.color}`}><Icon size={21} /></div>
                <span className="text-xs text-gray-400">{loading ? 'Loading' : 'Live'}</span>
              </div>
              <p className="mt-4 text-sm text-gray-500">{stat.label}</p>
              <h2 className="mt-1 text-2xl font-bold text-gray-900">{loading ? '—' : stat.value}</h2>
            </div>
          )
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-900">Workspace activity</h2>
              <p className="mt-1 text-xs text-gray-400">Conversations updated and tasks created</p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <span className="flex items-center gap-2 text-gray-500">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-600" /> Conversations
              </span>
              <span className="flex items-center gap-2 text-gray-500">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Tasks
              </span>
            </div>
          </div>
          {activityCount === 0 && !loading ? (
            <div className="flex h-72 items-center justify-center text-sm text-gray-400">No activity for this period.</div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="chatGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5146c7" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#5146c7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e8ef" />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9295a6' }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9295a6' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="chats" name="Conversations" stroke="#5146c7" strokeWidth={2.5} fill="url(#chatGradient)" />
                  <Area type="monotone" dataKey="tasks" name="Tasks" stroke="#0ea5e9" strokeWidth={2.5} fill="transparent" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-gray-900">Task distribution</h2>
          <p className="mt-1 text-xs text-gray-400">Current saved task status breakdown</p>
          {data.tasks.length ? (
            <>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={taskDistribution} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={82} paddingAngle={4}>
                      {taskDistribution.map((item, index) => <Cell key={item.name} fill={COLORS[index]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3">
                {taskDistribution.map((item, index) => (
                  <div key={item.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-gray-500">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[index] }} />
                      {item.name}
                    </span>
                    <span className="font-semibold text-gray-800">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-gray-400">
              {loading ? 'Loading tasks...' : 'No tasks to display.'}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="font-semibold text-gray-900">Agent execution metrics</h2>
            <p className="mt-1 text-xs text-gray-400">Real AI routing and latency from the last 7 days.</p>
          </div>
          {data.aiAgents.length ? (
            <div className="space-y-3">
              {data.aiAgents.map(item => (
                <div key={item.agent} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{item.agent}</p>
                    <p className="text-xs text-gray-500">{item.successful_requests}/{item.requests} successful</p>
                  </div>
                  <p className="text-sm font-bold text-brand-600">{Math.round(Number(item.average_duration_ms || 0))} ms</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-52 flex-col items-center justify-center rounded-xl bg-slate-50 text-center">
              <Bot size={28} className="text-brand-600" />
              <p className="mt-3 text-sm font-medium text-gray-700">No AI executions recorded</p>
              <p className="mt-1 text-xs text-gray-500">Real metrics will appear after chat requests.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-gray-900">Recent activity</h2>
              <p className="mt-1 text-xs text-gray-400">Latest saved workspace events</p>
            </div>
            <Activity size={19} className="text-brand-600" />
          </div>
          <div className="space-y-4">
            {recentActivity.map((item, index) => {
              const Icon = item.icon
              return (
                <div key={`${item.description}-${item.title}-${index}`} className="flex items-start gap-3">
                  <div className="rounded-xl bg-brand-50 p-2.5 text-brand-600"><Icon size={17} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-5 text-gray-800">{item.title}</p>
                    <p className="mt-1 text-xs text-gray-400">{item.description}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-gray-400"><Clock3 size={12} /> {relativeTime(item.date)}</p>
                  </div>
                </div>
              )
            })}
            {!loading && recentActivity.length === 0 && <p className="py-5 text-sm text-gray-400">No recent activity.</p>}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Zap className="text-brand-600" size={20} />
          <h2 className="font-semibold text-gray-900">Workspace insights</h2>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-400">Average response time</p>
            <p className="mt-2 text-xl font-bold text-gray-900">
              {loading || !data.aiOverview
                ? '—'
                : `${Math.round(Number(data.aiOverview.average_duration_ms || 0))} ms`}
            </p>
            <p className="mt-1 text-xs text-gray-500">Real AI execution latency.</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-400">Task completion rate</p>
            <p className="mt-2 text-xl font-bold text-gray-900">{loading ? '—' : completionRate}</p>
            <p className="mt-1 text-xs text-gray-500">Based on saved task statuses.</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-400">Activity in selected period</p>
            <p className="mt-2 text-xl font-bold text-gray-900">{loading ? '—' : activityCount}</p>
            <p className="mt-1 text-xs text-gray-500">Conversations and tasks.</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-400">AI requests</p>
            <p className="mt-2 text-xl font-bold text-gray-900">
              {loading || !data.aiOverview ? '—' : Number(data.aiOverview.total_requests || 0)}
            </p>
            <p className="mt-1 text-xs text-gray-500">Successful and failed executions.</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-xs text-gray-400">Token usage</p>
            <p className="mt-2 text-xl font-bold text-gray-900">
              {loading || !data.aiOverview ? '—' : Number(data.aiOverview.total_tokens || 0)}
            </p>
            <p className="mt-1 text-xs text-gray-500">When provider usage is available.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
