
/* Displays integrations and makes unsupported connection setup explicit. */
import { useState } from 'react'
import {
  Search,
  Plug,
  XCircle,
  Cloud,
  MessageSquare,
  Mail,
  GitBranch,
  CalendarDays,
  X
} from 'lucide-react'

const initialIntegrations = [
  {
    id: 1,
    name: 'Google Drive',
    category: 'Cloud Storage',
    description: 'Access and manage company files stored in Google Drive.',
    icon: Cloud,
    color: 'bg-blue-50 text-blue-600',
    popular: true
  },
  {
    id: 2,
    name: 'Slack',
    category: 'Communication',
    description: 'Connect team conversations and receive workspace notifications.',
    icon: MessageSquare,
    color: 'bg-purple-50 text-purple-600',
    popular: true
  },
  {
    id: 3,
    name: 'GitHub',
    category: 'Development',
    description: 'Connect repositories, track issues and access development updates.',
    icon: GitBranch,
    color: 'bg-gray-100 text-gray-800',
    popular: true
  },
  {
    id: 4,
    name: 'Gmail',
    category: 'Communication',
    description: 'Connect email workflows and organise important messages.',
    icon: Mail,
    color: 'bg-red-50 text-red-600',
    popular: true
  },
  {
    id: 5,
    name: 'Google Calendar',
    category: 'Productivity',
    description: 'Manage events, schedules and calendar information.',
    icon: CalendarDays,
    color: 'bg-emerald-50 text-emerald-600',
    popular: false
  }
]

export default function Integrations() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [selectedIntegration, setSelectedIntegration] = useState(null)

  const integrations = initialIntegrations
  const connectedCount = 0

  const categories = [
    'All',
    'Communication',
    'Cloud Storage',
    'Development',
    'Productivity'
  ]

  const filteredIntegrations = integrations.filter(item => {
    const matchesSearch =
      `${item.name} ${item.description} ${item.category}`
        .toLowerCase()
        .includes(search.toLowerCase())

    const matchesCategory = category === 'All' || item.category === category

    return matchesSearch && matchesCategory
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">Integrations</h1>
          </div>
          <p className="mt-1 text-sm text-gray-500">Review available integrations and their setup requirements.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-600">
          <Plug size={17} className="text-purple-600" />
          {connectedCount} of {integrations.length} connected
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Available Integrations</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">{integrations.length}</h2>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Connected</p>
          <h2 className="mt-2 text-2xl font-bold text-emerald-600">{connectedCount}</h2>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Not Connected</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900">{integrations.length - connectedCount}</h2>
        </div>
      </div>

      <div className="rounded-2xl border border-purple-100 bg-purple-50/60 p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-white p-2.5 text-purple-600">
            <Plug size={21} />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Expand your workspace</h3>
            <p className="mt-1 text-sm leading-6 text-gray-600">
              Integrations help Nexora AI work with your existing business tools.
              No external integration connections are configured in this deployment.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search integrations..."
            className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-purple-400"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map(item => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                category === item
                  ? 'bg-purple-600 text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:border-purple-300'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">Available Integrations</h2>
        <span className="text-xs text-gray-400">{filteredIntegrations.length} results</span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredIntegrations.map(item => {
          const Icon = item.icon

          return (
            <div key={item.id} className="flex flex-col rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-start justify-between">
                <div className={`rounded-xl p-3 ${item.color}`}>
                  <Icon size={25} />
                </div>
                <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                  <XCircle size={13} /> Setup unavailable
                </span>
              </div>

              <div className="mt-4 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-gray-900">{item.name}</h3>
                  {item.popular && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">Popular</span>
                  )}
                </div>
                <p className="mt-1 text-xs font-medium text-purple-600">{item.category}</p>
                <p className="mt-3 text-sm leading-6 text-gray-500">{item.description}</p>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedIntegration(item)}
                  className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
                >
                  View setup requirements
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {filteredIntegrations.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <Plug className="mx-auto text-gray-300" size={34} />
          <p className="mt-3 font-medium text-gray-700">No integrations found</p>
          <p className="mt-1 text-sm text-gray-400">Try changing your search or category.</p>
        </div>
      )}

      {selectedIntegration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Integration Details</h2>
              <button onClick={() => setSelectedIntegration(null)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100">
                <X size={20} />
              </button>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <div className={`rounded-xl p-3 ${selectedIntegration.color}`}>
                <selectedIntegration.icon size={25} />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">{selectedIntegration.name}</h3>
                <p className="text-xs text-gray-500">{selectedIntegration.category}</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-6 text-gray-500">{selectedIntegration.description}</p>

            <div className="mt-4 rounded-xl bg-gray-50 p-4">
              <p className="text-xs text-gray-400">Connection status</p>
              <p className="mt-1 text-sm font-semibold text-amber-700">Connection setup unavailable</p>
              <p className="mt-2 text-xs leading-5 text-gray-400">
                OAuth and provider API credentials are not configured. No external account has been connected.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedIntegration(null)}
              className="mt-5 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
