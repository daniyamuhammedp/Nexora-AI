
/* Manages Nexora AI profile, workspace, AI, notification, and appearance preferences. */
import { useState } from 'react'
import {
  User, Building2, BrainCircuit, Bell, Palette,
  ShieldCheck, Save, Sun, Globe,
  Mail, CheckCircle2, RotateCcw
} from 'lucide-react'
import { useAuth } from '../context/useAuth'

const defaultSettings = {
  model: 'Groq',
  temperature: '0.7',
  responseLength: 'Balanced',
  emailNotifications: true,
  taskNotifications: true,
  agentNotifications: false,
  weeklyReports: true,
  theme: 'Light',
  language: 'English',
  timezone: 'Asia/Kolkata'
}

const readSettings = key => {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return { settings: defaultSettings, error: '' }

    const parsed = JSON.parse(saved)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Stored preferences have an invalid format.')
    }

    return { settings: { ...defaultSettings, ...parsed }, error: '' }
  } catch (error) {
    console.error('Unable to read saved preferences:', error)
    return {
      settings: defaultSettings,
      error: 'Saved preferences could not be read. Reset them to continue.'
    }
  }
}

const tabs = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'workspace', label: 'Workspace', icon: Building2 },
  { id: 'ai', label: 'AI Preferences', icon: BrainCircuit },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'appearance', label: 'Appearance', icon: Palette }
]

function Toggle({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="text-sm font-medium text-gray-800">{label}</p>
        <p className="mt-1 text-xs leading-5 text-gray-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-purple-600' : 'bg-gray-200'}`}
      >
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </div>
  )
}

function Field({ label, children, description }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
      {children}
      {description && <p className="mt-1.5 text-xs text-gray-400">{description}</p>}
    </div>
  )
}

export default function Settings() {
  const { user } = useAuth()
  const storageKey = `nexora_preferences_${user?.id || 'current-user'}`
  const [initialState] = useState(() => readSettings(storageKey))
  const [settings, setSettings] = useState(initialState.settings)
  const [activeTab, setActiveTab] = useState('profile')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(initialState.error)

  const updateSetting = (key, value) => {
    setSettings(previous => ({ ...previous, [key]: value }))
    setSaved(false)
  }

  const saveSettings = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings))
      setError('')
      setSaved(true)
    } catch (saveError) {
      console.error('Unable to save preferences:', saveError)
      setError('Preferences could not be saved in this browser.')
      setSaved(false)
    }
  }

  const resetSettings = () => {
    try {
      localStorage.removeItem(storageKey)
      setSettings(defaultSettings)
      setError('')
      setSaved(false)
    } catch (resetError) {
      console.error('Unable to reset preferences:', resetError)
      setError('Preferences could not be reset in this browser.')
    }
  }

  const inputClass = 'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-700 outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-50'
  const selectClass = `${inputClass} cursor-pointer`

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="mt-1 text-sm text-gray-500">Manage your account and workspace preferences.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={resetSettings}
            className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            <RotateCcw size={16} /> Reset
          </button>
          <button
            onClick={saveSettings}
            className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
          >
            <Save size={16} /> Save Changes
          </button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 size={18} />
          Preferences saved on this browser for this account.
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[240px_1fr]">
        <div className="rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
          <div className="border-b border-gray-100 px-3 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Preferences</p>
          </div>
          <nav className="mt-2 space-y-1">
            {tabs.map(tab => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                    activeTab === tab.id
                      ? 'bg-purple-50 text-purple-700'
                      : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'
                  }`}
                >
                  <Icon size={18} />
                  {tab.label}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="min-w-0 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Profile Settings</h2>
                <p className="mt-1 text-sm text-gray-400">Account information from your signed-in profile.</p>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-100 text-xl font-bold text-purple-700">
                  {(user?.full_name || 'User').split(' ').map(word => word[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-gray-800">{user?.full_name || 'User'}</p>
                  <p className="mt-1 text-xs text-gray-400">{user?.role || 'User'}</p>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Full name">
                  <input className={`${inputClass} bg-gray-50`} value={user?.full_name || ''} readOnly />
                </Field>
                <Field label="Email address">
                  <input type="email" className={`${inputClass} bg-gray-50`} value={user?.email || ''} readOnly />
                </Field>
                <Field label="Role">
                  <input className={`${inputClass} bg-gray-50`} value={user?.role || 'User'} readOnly />
                </Field>
                <Field label="Account access" description="Profile and password changes are not available from this page.">
                  <div className="flex min-h-[42px] items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-500">
                    <Mail size={15} /> Managed by account authentication
                  </div>
                </Field>
              </div>
            </div>
          )}

          {activeTab === 'workspace' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Workspace Settings</h2>
                <p className="mt-1 text-sm text-gray-400">Review local regional preferences for this workspace.</p>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-purple-50 p-4">
                <div className="rounded-xl bg-white p-3 text-purple-600"><Building2 size={22} /></div>
                <p className="text-sm leading-6 text-gray-600">
                  Workspace administration is not configured for this account. Language and timezone selections below are saved as local preferences.
                </p>
              </div>

              <Field label="Workspace language">
                <select className={selectClass} value={settings.language} onChange={e => updateSetting('language', e.target.value)}>
                  <option>English</option>
                  <option>Malayalam</option>
                  <option>Hindi</option>
                </select>
              </Field>

              <Field label="Timezone">
                <select className={selectClass} value={settings.timezone} onChange={e => updateSetting('timezone', e.target.value)}>
                  <option value="Asia/Kolkata">India Standard Time (IST)</option>
                  <option value="Asia/Dubai">Gulf Standard Time (GST)</option>
                  <option value="Europe/London">London (GMT/BST)</option>
                  <option value="America/New_York">Eastern Time (ET)</option>
                  <option value="UTC">UTC</option>
                </select>
              </Field>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">AI Preferences</h2>
                <p className="mt-1 text-sm text-gray-400">Configure the default AI behaviour for your workspace.</p>
              </div>

              <div className="rounded-xl border border-purple-100 bg-purple-50 p-4">
                <div className="flex items-center gap-2 text-purple-700">
                  <BrainCircuit size={19} />
                  <p className="text-sm font-semibold">AI Configuration</p>
                </div>
                <p className="mt-2 text-xs leading-5 text-gray-500">AI settings are saved as local preferences; the current chat service does not consume these values.</p>
              </div>

              <Field label="AI provider" description="The server currently uses its configured Groq model.">
                <div className={`${inputClass} bg-gray-50`}>Groq</div>
              </Field>

              <Field label={`Temperature: ${settings.temperature}`} description="Lower values produce more consistent responses; higher values allow more variation.">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={settings.temperature}
                  onChange={e => updateSetting('temperature', e.target.value)}
                  className="w-full accent-purple-600"
                />
                <div className="mt-1 flex justify-between text-xs text-gray-400">
                  <span>Precise (0)</span>
                  <span>Creative (1)</span>
                </div>
              </Field>

              <Field label="Response length">
                <select className={selectClass} value={settings.responseLength} onChange={e => updateSetting('responseLength', e.target.value)}>
                  <option>Concise</option>
                  <option>Balanced</option>
                  <option>Detailed</option>
                </select>
              </Field>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Notification Preferences</h2>
                <p className="mt-1 text-sm text-gray-400">Choose local preferences; notifications are not delivered by this release.</p>
              </div>

              <div className="divide-y divide-gray-100">
                <Toggle
                  label="Email notifications"
                  description="Receive important workspace updates through email."
                  checked={settings.emailNotifications}
                  onChange={value => updateSetting('emailNotifications', value)}
                />
                <Toggle
                  label="Task notifications"
                  description="Get notified about task assignments, deadlines and updates."
                  checked={settings.taskNotifications}
                  onChange={value => updateSetting('taskNotifications', value)}
                />
                <Toggle
                  label="AI agent notifications"
                  description="Receive updates when AI agents complete their activities."
                  checked={settings.agentNotifications}
                  onChange={value => updateSetting('agentNotifications', value)}
                />
                <Toggle
                  label="Weekly reports"
                  description="Receive a summary of your workspace activity every week."
                  checked={settings.weeklyReports}
                  onChange={value => updateSetting('weeklyReports', value)}
                />
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Appearance</h2>
                <p className="mt-1 text-sm text-gray-400">Customise how your workspace looks.</p>
              </div>

              <div>
                <p className="mb-3 text-sm font-medium text-gray-700">Theme preference</p>
                <div className="max-w-sm rounded-xl border border-brand-500 bg-brand-50 p-4">
                  <div className="flex items-center justify-between">
                    <Sun size={22} className="text-brand-600" />
                    <CheckCircle2 size={18} className="text-brand-600" />
                  </div>
                  <p className="mt-4 text-sm font-semibold text-gray-800">Light mode</p>
                  <p className="mt-1 text-xs text-gray-500">The current workspace appearance.</p>
                </div>
                <p className="mt-3 text-xs text-gray-500">Dark appearance is not supported in this release.</p>
              </div>

              <Field label="Language">
                <select className={selectClass} value={settings.language} onChange={e => updateSetting('language', e.target.value)}>
                  <option>English</option>
                  <option>Malayalam</option>
                  <option>Hindi</option>
                </select>
              </Field>

              <div className="rounded-xl bg-gray-50 p-4">
                <div className="flex items-center gap-2 text-gray-700">
                  <Globe size={18} />
                  <p className="text-sm font-medium">Regional preferences</p>
                </div>
                <p className="mt-1 text-xs leading-5 text-gray-400">Language and timezone preferences are saved in this browser; application-wide localisation is not available yet.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-emerald-600" />
        <div>
          <p className="text-sm font-semibold text-gray-800">Account and security</p>
          <p className="mt-1 text-xs leading-5 text-gray-400">Account profile and password updates are not available here. Preference data stays in this browser and is not sent to the server.</p>
        </div>
      </div>
    </div>
  )
}

