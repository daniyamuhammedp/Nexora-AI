
/* Manages AI agents, their configurations, statuses, and activity history. */
import { useCallback, useEffect, useState } from 'react'
import api from '../services/api'
import {
  Bot, Plus, Search, Play, Pause, Settings2,
  Activity, CheckCircle2, Clock3, Zap, X, Pencil, Trash2,
  FileSearch, ClipboardList, Sparkles
} from 'lucide-react'

const emptyForm = {
  name: '',
  description: '',
  type: 'General',
  model: 'Groq',
  instructions: ''
}

const mapAgent = agent => {
  const type = agent.agent_type || agent.type || 'General'
  const icon = type === 'Research' || type === 'Document Analysis'
    ? FileSearch
    : type === 'Productivity'
      ? ClipboardList
      : type === 'Knowledge'
        ? Sparkles
        : Bot

  return {
    ...agent,
    type,
    status: agent.status === 'active'
      ? 'Active'
      : agent.status === 'inactive'
        ? 'Inactive'
        : 'Paused',
    model: agent.configuration?.model || 'Groq',
    instructions: agent.configuration?.instructions || '',
    icon,
    color: 'bg-brand-50 text-brand-600'
  }
}

const parseAgents = data => {
  if (!Array.isArray(data?.agents)) {
    throw new Error('Invalid agents response from server.')
  }
  return data.agents.map(mapAgent)
}

export default function Agents() {
  const [agents, setAgents] = useState([])
  const [activity, setActivity] = useState([])
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [selectedAgent, setSelectedAgent] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const activeCount = agents.filter(agent => agent.status === 'Active').length
  const pausedCount = agents.filter(agent => agent.status === 'Paused').length

  const filteredAgents = agents.filter(agent =>
    `${agent.name} ${agent.description} ${agent.type}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const fetchAgents = useCallback(async () => {
    try {
      const { data } = await api.get('/agents')
      setAgents(parseAgents(data))
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Unable to load agents.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    api.get('/agents')
      .then(({ data }) => {
        if (active) {
          setAgents(parseAgents(data))
          setError('')
        }
      })
      .catch(requestError => {
        if (active) {
          setError(requestError.response?.data?.message || requestError.message || 'Unable to load agents.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  const addActivity = (title, status = 'Updated') => {
    setActivity(previous => [
      { id: previous.length ? previous[0].id + 1 : 1, title, time: 'Just now', status },
      ...previous
    ].slice(0, 6))
  }

  const openCreateModal = () => {
    setEditingId(null)
    setForm(emptyForm)
    setError('')
    setShowModal(true)
  }

  const openEditModal = agent => {
    setEditingId(agent.id)
    setForm({
      name: agent.name,
      description: agent.description,
      type: agent.type,
      model: agent.model,
      instructions: agent.instructions
    })
    setError('')
    setShowModal(true)
  }

  const saveAgent = async event => {
    event.preventDefault()

    if (!form.name.trim()) {
      setError('Agent name is required.')
      return
    }

    setSaving(true)
    setError('')
    const currentAgent = agents.find(agent => agent.id === editingId)
    const payload = {
      name: form.name.trim(),
      description: form.description,
      agent_type: form.type,
      status: currentAgent?.status.toLowerCase() || 'paused',
      configuration: {
        model: form.model,
        instructions: form.instructions
      }
    }

    try {
      const response = editingId
        ? await api.put(`/agents/${editingId}`, payload)
        : await api.post('/agents', payload)

      if (editingId) {
        const updatedAgent = mapAgent({ ...currentAgent, ...payload, ...form, configuration: payload.configuration })
        setAgents(previous => previous.map(agent => agent.id === editingId ? updatedAgent : agent))
        addActivity(`${form.name} configuration was updated`)
      } else {
        setAgents(previous => [mapAgent(response.data.agent), ...previous])
        addActivity(`${form.name} agent was created`)
      }

      setShowModal(false)
      setForm(emptyForm)
      setEditingId(null)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save the agent.')
    } finally {
      setSaving(false)
    }
  }

  const toggleAgent = async agent => {
    const nextStatus = agent.status === 'Active' ? 'paused' : 'active'
    try {
      setError('')
      await api.put(`/agents/${agent.id}`, { status: nextStatus })
      const displayStatus = nextStatus === 'active' ? 'Active' : 'Paused'
      setAgents(previous => previous.map(item =>
        item.id === agent.id ? { ...item, status: displayStatus } : item
      ))
      addActivity(`${agent.name} was ${displayStatus.toLowerCase()}`)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update agent status.')
    }
  }

  const deleteAgent = async agent => {
    if (!window.confirm(`Delete ${agent.name}?`)) return

    try {
      setError('')
      await api.delete(`/agents/${agent.id}`)
      setAgents(previous => previous.filter(item => item.id !== agent.id))
      setSelectedAgent(null)
      addActivity(`${agent.name} agent was deleted`)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to delete the agent.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">AI Agents</h1>
          </div>
          <p className="mt-1 text-sm text-gray-500">Create, configure, and manage your saved agents.</p>
        </div>
        <button type="button" onClick={openCreateModal} className="flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700">
          <Plus size={18} /> Create Agent
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              fetchAgents()
            }}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total Agents', value: agents.length, icon: Bot, color: 'text-brand-600', bg: 'bg-brand-50' },
          { label: 'Active Agents', value: activeCount, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Paused Agents', value: pausedCount, icon: Pause, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'Agent Runs', value: 'Not available', icon: Zap, color: 'text-slate-500', bg: 'bg-slate-100' }
        ].map((stat, index) => {
          const Icon = stat.icon
          return (
            <div key={index} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{stat.label}</p>
                  <h2 className="mt-2 text-2xl font-bold text-gray-900">{stat.value}</h2>
                </div>
                <div className={`rounded-xl p-3 ${stat.bg} ${stat.color}`}><Icon size={22} /></div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold text-gray-900">Your Agents</h2>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search agents..." className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-purple-400" />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500">
          Loading agents...
        </div>
      ) : (
      <>
      <div className="grid gap-4 md:grid-cols-2">
        {filteredAgents.map(agent => {
          const Icon = agent.icon || Bot
          return (
            <div key={agent.id} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`rounded-xl p-3 ${agent.color}`}><Icon size={23} /></div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{agent.name}</h3>
                    <p className="mt-0.5 text-xs text-gray-500">{agent.type}</p>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${agent.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                  {agent.status}
                </span>
              </div>

              <p className="mt-4 min-h-10 text-sm leading-6 text-gray-500">{agent.description}</p>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                <div>
                  <p className="text-xs text-gray-400">Executions</p>
                  <p className="mt-1 text-sm font-semibold text-gray-800">Not tracked</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Provider preference</p>
                  <p className="mt-1 text-sm font-semibold text-gray-800">{agent.model}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
                <button onClick={() => setSelectedAgent(agent)} className="text-sm font-medium text-purple-600 hover:text-purple-800">
                  View details
                </button>
                <div className="flex items-center gap-2">
                  <button onClick={() => openEditModal(agent)} title="Edit agent" className="rounded-lg border border-gray-200 p-2 text-gray-500 hover:bg-gray-50">
                    <Pencil size={16} />
                  </button>
                  <button onClick={() => toggleAgent(agent)} title={agent.status === 'Active' ? 'Pause agent' : 'Activate agent'} className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${agent.status === 'Active' ? 'bg-amber-50 text-amber-700 hover:bg-amber-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
                    {agent.status === 'Active' ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Activate</>}
                  </button>
                  <button onClick={() => deleteAgent(agent)} title="Delete agent" className="rounded-lg border border-gray-200 p-2 text-red-500 hover:bg-red-50">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {filteredAgents.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <Bot className="mx-auto text-gray-300" size={34} />
          <p className="mt-3 font-medium text-gray-700">No agents found</p>
          <p className="mt-1 text-sm text-gray-400">{agents.length ? 'Try another search.' : 'Create an agent to get started.'}</p>
        </div>
      )}
      </>
      )}

      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <Activity className="text-brand-600" size={20} />
          <h2 className="font-semibold text-gray-900">Recent Agent Updates</h2>
        </div>
        {activity.length ? <div className="space-y-4">
          {activity.map(item => (
            <div key={item.id} className="flex items-start gap-3">
              <div className={`mt-0.5 rounded-full p-2 ${item.status === 'Completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                {item.status === 'Completed' ? <CheckCircle2 size={16} /> : <Settings2 size={16} />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-800">{item.title}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-gray-400"><Clock3 size={12} /> {item.time}</p>
              </div>
            </div>
          ))}
        </div> : (
          <p className="text-sm text-gray-500">
            Agent execution history is not available. Updates made during this session will appear here.
          </p>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <form onSubmit={saveAgent} className="my-6 w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{editingId ? 'Edit Agent' : 'Create New Agent'}</h2>
                <p className="mt-1 text-sm text-gray-500">Configure your AI agent.</p>
              </div>
              <button type="button" onClick={() => setShowModal(false)} aria-label="Close agent form" className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"><X size={20} /></button>
            </div>

            {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

            <div className="space-y-4">
              <div>
                <label htmlFor="agent-name" className="mb-1.5 block text-sm font-medium text-gray-700">Agent name</label>
                <input id="agent-name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Customer Support Agent" className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-purple-400" />
              </div>
              <div>
                <label htmlFor="agent-description" className="mb-1.5 block text-sm font-medium text-gray-700">Description</label>
                <textarea id="agent-description" rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What does this agent do?" className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-purple-400" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="agent-type" className="mb-1.5 block text-sm font-medium text-gray-700">Agent type</label>
                  <select id="agent-type" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none">
                    <option>General</option><option>Research</option><option>Document Analysis</option><option>Productivity</option><option>Knowledge</option><option>Customer Support</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="agent-provider" className="mb-1.5 block text-sm font-medium text-gray-700">Provider preference</label>
                  <select id="agent-provider" value={form.model} onChange={e => setForm({ ...form, model: e.target.value })} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none">
                    <option>Groq</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="agent-instructions" className="mb-1.5 block text-sm font-medium text-gray-700">System instructions</label>
                <textarea id="agent-instructions" rows={4} value={form.instructions} onChange={e => setForm({ ...form, instructions: e.target.value })} placeholder="Describe how the agent should behave..." className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-purple-400" />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setShowModal(false)} disabled={saving} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-600">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60">{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Agent'}</button>
            </div>
          </form>
        </div>
      )}

      {selectedAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Agent Details</h2>
              <button onClick={() => setSelectedAgent(null)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"><X size={20} /></button>
            </div>
            <h3 className="mt-5 text-base font-semibold text-purple-700">{selectedAgent.name}</h3>
            <p className="mt-2 text-sm leading-6 text-gray-500">{selectedAgent.description}</p>
            <div className="mt-5 space-y-3 rounded-xl bg-gray-50 p-4 text-sm">
              <p><span className="text-gray-400">Status:</span> <strong>{selectedAgent.status}</strong></p>
              <p><span className="text-gray-400">Type:</span> <strong>{selectedAgent.type}</strong></p>
              <p><span className="text-gray-400">Provider preference:</span> <strong>{selectedAgent.model}</strong></p>
              <p><span className="text-gray-400">Executions:</span> <strong>Not tracked</strong></p>
              <div><p className="text-gray-400">Instructions:</p><p className="mt-1 text-gray-700">{selectedAgent.instructions || 'No instructions added.'}</p></div>
            </div>
            <button type="button" onClick={() => setSelectedAgent(null)} className="mt-5 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white hover:bg-brand-700">Close</button>
          </div>
        </div>
      )}
    </div>
  )
}
