
/* Provides the AI chat workspace, conversation history and message interactions. */

import { useEffect, useRef, useState } from 'react'
import api from '../services/api'
import { useAuth } from '../context/useAuth'
import {
    Bot,
    Plus,
    Search,
    Send,
    FileText,
    Sparkles,
    User,
    MessageSquare,
    PanelLeftClose,
    Copy,
    Square,
    CheckCircle2,
} from 'lucide-react'

const suggestions = [
    {
        title: 'Company knowledge',
        description: 'Explain our company policies and procedures.',
        prompt: 'Explain the important company policies and procedures.',
    },
    {
        title: 'Create a task plan',
        description: 'Help me organise a project into tasks.',
        prompt: 'Help me create a project plan with clear tasks and deadlines.',
    },
    {
        title: 'Summarise information',
        description: 'Turn lengthy information into key points.',
        prompt: 'How can I summarise a lengthy company document?',
    },
]

const formatConversationTime = (dateValue) => {
    if (!dateValue) return 'Just now'

    const date = new Date(dateValue)

    if (Number.isNaN(date.getTime())) return ''
    if (date.toDateString() === new Date().toDateString()) return 'Today'

    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)

    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'

    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    })
}

function AIWorkspace() {
    const { user } = useAuth()
    const [conversations, setConversations] = useState([])
    const [activeConversation, setActiveConversation] = useState(null)
    const [messages, setMessages] = useState([])
    const [input, setInput] = useState('')
    const [isTyping, setIsTyping] = useState(false)
    const [isLoadingConversations, setIsLoadingConversations] = useState(true)
    const [isLoadingMessages, setIsLoadingMessages] = useState(false)
    const [error, setError] = useState('')
    const [copiedMessageId, setCopiedMessageId] = useState(null)
    const [approvingId, setApprovingId] = useState(null)
    const conversationViewRequest = useRef(0)
    const pendingMessageSequence = useRef(0)
    const activeStreamController = useRef(null)

    useEffect(() => {
        let cancelled = false

        const loadConversations = async () => {
            try {
                const response = await api.get('/conversations')

                if (!cancelled) {
                    setConversations(response.data.conversations)
                }
            } catch (requestError) {
                if (!cancelled) {
                    setError(
                        requestError.response?.data?.message ||
                        'Unable to load your conversations.',
                    )
                }
            } finally {
                if (!cancelled) setIsLoadingConversations(false)
            }
        }

        loadConversations()

        return () => {
            cancelled = true
        }
    }, [])

    const startNewChat = () => {
        activeStreamController.current?.abort()
        activeStreamController.current = null
        conversationViewRequest.current += 1
        setActiveConversation(null)
        setMessages([])
        setInput('')
        setError('')
        setIsTyping(false)
        setIsLoadingMessages(false)
        setCopiedMessageId(null)
    }

    const selectConversation = async (conversation) => {
        activeStreamController.current?.abort()
        activeStreamController.current = null
        const requestId = ++conversationViewRequest.current
        setActiveConversation(conversation)
        setMessages([])
        setError('')
        setIsTyping(false)
        setCopiedMessageId(null)
        setIsLoadingMessages(true)

        try {
            const response = await api.get(
                `/conversations/${conversation.id}/messages`,
            )

            if (requestId === conversationViewRequest.current) {
                setMessages(response.data.messages)
            }
        } catch (requestError) {
            if (requestId === conversationViewRequest.current) {
                setError(
                    requestError.response?.data?.message ||
                    'Unable to load this conversation.',
                )
            }
        } finally {
            if (requestId === conversationViewRequest.current) {
                setIsLoadingMessages(false)
            }
        }
    }

    const sendMessage = async (message = input) => {
        const trimmedMessage = message.trim()

        if (!trimmedMessage || isTyping || isLoadingMessages) return

        const requestId = ++conversationViewRequest.current
        const pendingMessageId = `pending-${++pendingMessageSequence.current}`
        const userMessage = {
            id: pendingMessageId,
            role: 'user',
            content: trimmedMessage,
        }

        let conversation = activeConversation
        const streamingAssistantId = `assistant-stream-${++pendingMessageSequence.current}`

        setError('')
        setMessages((previous) => [...previous, userMessage])
        setInput('')
        setIsTyping(true)

        try {
            if (!conversation) {
                const title = trimmedMessage.length > 30
                    ? `${trimmedMessage.slice(0, 30)}...`
                    : trimmedMessage
                const response = await api.post('/conversations', { title })

                conversation = { ...response.data.conversation, message_count: 0 }

                setConversations((previous) => [
                    conversation,
                    ...previous.filter((item) => item.id !== conversation.id),
                ])

                if (requestId === conversationViewRequest.current) {
                    setActiveConversation(conversation)
                }
            }

            setMessages((previous) => [
                ...previous,
                {
                    id: streamingAssistantId,
                    role: 'assistant',
                    content: '',
                    sources: [],
                },
            ])

            const controller = new AbortController()
            activeStreamController.current = controller
            const token = localStorage.getItem('nexora_token')
            const apiBaseUrl =
                import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
            const response = await fetch(`${apiBaseUrl}/ai/chat/stream`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    Accept: 'text/event-stream',
                },
                body: JSON.stringify({
                    conversationId: conversation.id,
                    message: trimmedMessage,
                }),
                signal: controller.signal,
            })

            if (!response.ok) {
                let errorMessage = 'Unable to get a response from the AI service.'
                try {
                    const errorBody = await response.json()
                    errorMessage = errorBody.message || errorMessage
                } catch {
                    // The response does not contain a JSON error body.
                }
                throw new Error(errorMessage)
            }

            if (!response.body) {
                throw new Error('The streaming response is unavailable.')
            }

            const reader = response.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''
            let completedAssistant = null
            let completedUser = null
            let sources = []
            let pendingApprovals = []

            const processEventBlock = (block) => {
                const lines = block.split('\n')
                let eventName = ''
                const dataLines = []

                for (const line of lines) {
                    if (line.startsWith('event:')) {
                        eventName = line.slice(6).trim()
                    } else if (line.startsWith('data:')) {
                        dataLines.push(line.slice(5).trimStart())
                    }
                }

                if (!eventName || dataLines.length === 0) return

                let data
                try {
                    data = JSON.parse(dataLines.join('\n'))
                } catch {
                    setError('A streaming response contained invalid data.')
                    return
                }

                if (eventName === 'token' && typeof data.content === 'string') {
                    setMessages((previous) =>
                        previous.map((item) =>
                            item.id === streamingAssistantId
                                ? { ...item, content: item.content + data.content }
                                : item,
                        ),
                    )
                } else if (eventName === 'status') {
                    setMessages((previous) =>
                        previous.map((item) =>
                            item.id === streamingAssistantId
                                ? { ...item, status: data.content || '' }
                                : item,
                        ),
                    )
                } else if (eventName === 'metadata') {
                    sources = data.sources || []
                    pendingApprovals = data.pendingApprovals || []
                    setMessages((previous) =>
                        previous.map((item) =>
                            item.id === streamingAssistantId
                                ? {
                                    ...item,
                                    sources,
                                    execution: {
                                        agent: data.agent,
                                        route: data.route,
                                        toolsUsed: data.toolsUsed || [],
                                    },
                                    pendingApprovals,
                                }
                                : item,
                        ),
                    )
                } else if (eventName === 'done') {
                    completedAssistant = data.assistantMessage
                    completedUser = data.userMessage
                    sources = data.sources || sources
                    pendingApprovals =
                        data.pendingApprovals || pendingApprovals
                } else if (eventName === 'error') {
                    throw new Error(data.message || 'The AI response failed.')
                }
            }

            while (true) {
                const { value, done } = await reader.read()
                if (done) break

                buffer += decoder.decode(value, { stream: true })
                let separatorIndex = buffer.indexOf('\n\n')
                while (separatorIndex >= 0) {
                    const block = buffer.slice(0, separatorIndex)
                    buffer = buffer.slice(separatorIndex + 2)
                    processEventBlock(block)
                    separatorIndex = buffer.indexOf('\n\n')
                }
            }

            if (buffer.trim()) processEventBlock(buffer)

            if (!completedAssistant) {
                throw new Error('The AI response ended before it was completed.')
            }

            const assistantMessage = {
                ...completedAssistant,
                sources,
                pendingApprovals,
            }

            const updatedConversation = {
                ...conversation,
                updated_at: assistantMessage.created_at,
                message_count: Number(conversation.message_count || 0) + 2,
            }

            setConversations((previous) => [
                updatedConversation,
                ...previous.filter((item) => item.id !== conversation.id),
            ])

            if (requestId === conversationViewRequest.current) {
                setActiveConversation(updatedConversation)
                setMessages((previous) => [
                    ...previous.map((item) =>
                        item.id === pendingMessageId
                            ? (completedUser || item)
                            : item.id === streamingAssistantId
                                ? assistantMessage
                                : item,
                    ),
                ])
            }
        } catch (requestError) {
            if (requestId === conversationViewRequest.current) {
                setMessages((previous) =>
                    previous.filter((item) => item.id !== streamingAssistantId),
                )
                if (requestError.name !== 'AbortError') {
                    setError(
                        requestError.message ||
                        'Unable to get a response from the AI service.',
                    )
                }
            }
        } finally {
            if (requestId === conversationViewRequest.current) {
                setIsTyping(false)
            }
        }
    }

    const stopGeneration = () => {
        activeStreamController.current?.abort()
        activeStreamController.current = null
        setIsTyping(false)
    }

    const approveTask = async (message, proposal) => {
        if (!proposal?.approvalId || approvingId) return

        setApprovingId(proposal.approvalId)
        setError('')

        try {
            const response = await api.post(
                `/ai/approvals/${proposal.approvalId}/confirm`,
            )
            setMessages((previous) =>
                previous.map((item) =>
                    item.id === message.id
                        ? {
                            ...item,
                            pendingApprovals: [],
                            content:
                                `${item.content}\n\nApproved: task "${response.data.task.title}" was created successfully.`,
                        }
                        : item,
                ),
            )
        } catch (approvalError) {
            setError(
                approvalError.response?.data?.message ||
                'The task approval could not be completed.',
            )
        } finally {
            setApprovingId(null)
        }
    }

    const copyResponse = async (message) => {
        try {
            if (!navigator.clipboard?.writeText) {
                throw new Error('Clipboard access is unavailable in this browser.')
            }

            await navigator.clipboard.writeText(message.content)
            setCopiedMessageId(message.id)
            setError('')
        } catch (copyError) {
            setError(copyError.message || 'Unable to copy the response.')
        }
    }

    return (
        <div className="flex h-[calc(100vh-100px)] min-h-[600px] overflow-hidden rounded-2xl border border-border bg-white">

            {/* Conversation history */}
            <aside className="hidden w-[260px] shrink-0 flex-col border-r border-border bg-gray-50/70 md:flex">

                <div className="flex items-center justify-between border-b border-border p-4">
                    <div className="flex items-center gap-2">
                        <MessageSquare size={18} className="text-primary" />
                        <h2 className="font-semibold text-foreground">
                            Conversations
                        </h2>
                    </div>

                    <button
                        onClick={startNewChat}
                        className="rounded-lg p-2 text-muted hover:bg-gray-100"
                        title="New chat"
                    >
                        <PanelLeftClose size={17} />
                    </button>
                </div>

                <div className="p-3">
                    <button
                        onClick={startNewChat}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-white transition hover:opacity-90"
                    >
                        <Plus size={17} />
                        New conversation
                    </button>
                </div>

                <div className="flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted">
                    <Search size={13} />
                    Recent chats
                </div>

                <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-4">
                    {isLoadingConversations ? (
                        <p className="px-3 py-3 text-sm text-muted">
                            Loading conversations...
                        </p>
                    ) : conversations.length === 0 ? (
                        <p className="px-3 py-3 text-sm text-muted">
                            No conversations yet.
                        </p>
                    ) : conversations.map((conversation) => (
                        <button
                            key={conversation.id}
                            onClick={() => selectConversation(conversation)}
                            className={`w-full rounded-xl px-3 py-3 text-left transition ${
                                activeConversation?.id === conversation.id
                                    ? 'bg-purple-100 text-primary'
                                    : 'text-gray-600 hover:bg-gray-100'
                            }`}
                        >
                            <p className="truncate text-sm font-medium">
                                {conversation.title}
                            </p>

                            <p className="mt-1 text-xs text-muted">
                                {formatConversationTime(
                                    conversation.updated_at || conversation.created_at,
                                )}
                            </p>
                        </button>
                    ))}
                </div>

                <div className="border-t border-border p-4">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-100 text-primary">
                            <User size={17} />
                        </div>

                        <div>
                            <p className="text-sm font-semibold text-foreground">
                                {user?.full_name || 'Workspace member'}
                            </p>
                            <p className="text-xs text-muted">
                                {user?.role || 'Workspace member'}
                            </p>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Main chat area */}
            <section className="flex min-w-0 flex-1 flex-col">

                {/* Chat header */}
                <header className="flex items-center justify-between border-b border-border px-5 py-4">

                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-primary">
                            <Bot size={22} />
                        </div>

                        <div>
                            <h2 className="font-semibold text-foreground">
                                Nexora AI
                            </h2>

                            <p className="flex items-center gap-1.5 text-xs text-muted">
                                <span className="h-2 w-2 rounded-full bg-green-500" />
                                Workspace assistant · Groq API
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={startNewChat}
                        className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-white transition hover:opacity-90"
                    >
                        <Plus size={17} />
                        New Chat
                    </button>

                </header>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">

                    {error && (
                        <p
                            role="alert"
                            className="mx-auto mb-4 max-w-3xl rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
                        >
                            {error}
                        </p>
                    )}

                    {isLoadingMessages ? (
                        <div className="flex h-full items-center justify-center text-sm text-muted">
                            Loading conversation...
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center">

                            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-100 text-primary">
                                <Sparkles size={30} />
                            </div>

                            <h1 className="text-center text-2xl font-bold text-foreground">
                                How can I help you today?
                            </h1>

                            <p className="mt-2 text-center text-sm text-muted">
                                Ask questions, organise work, or explore your company knowledge.
                            </p>

                            <div className="mt-8 grid w-full gap-3 sm:grid-cols-3">
                                {suggestions.map((suggestion) => (
                                    <button
                                        key={suggestion.title}
                                        onClick={() => sendMessage(suggestion.prompt)}
                                        className="rounded-xl border border-border p-4 text-left transition hover:border-purple-300 hover:bg-purple-50"
                                    >
                                        <Sparkles size={18} className="mb-3 text-primary" />

                                        <h3 className="text-sm font-semibold text-foreground">
                                            {suggestion.title}
                                        </h3>

                                        <p className="mt-2 text-xs leading-5 text-muted">
                                            {suggestion.description}
                                        </p>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="mx-auto max-w-3xl space-y-6">

                            {messages.map((message) => (
                                <div
                                    key={message.id}
                                    className={`flex gap-3 ${
                                        message.role === 'user'
                                            ? 'flex-row-reverse'
                                            : ''
                                    }`}
                                >
                                    <div
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                            message.role === 'assistant'
                                                ? 'bg-purple-100 text-primary'
                                                : 'bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        {message.role === 'assistant' ? (
                                            <Bot size={19} />
                                        ) : (
                                            <User size={19} />
                                        )}
                                    </div>

                                    <div
                                        className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                                            message.role === 'user'
                                                ? 'bg-primary text-white'
                                                : 'border border-border bg-gray-50 text-foreground'
                                        }`}
                                    >
                                        <p className="whitespace-pre-wrap text-sm leading-7">
                                            {message.content ||
                                                message.status ||
                                                (message.role === 'assistant' ? 'Nexora AI is thinking...' : '')}
                                        </p>

                                        {message.sources?.length > 0 && (
                                            <div className="mt-4 border-t border-border pt-3">
                                                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted">
                                                    <FileText size={14} />
                                                    Sources
                                                </p>
                                                <ul className="space-y-1">
                                                    {message.sources.map((source) => (
                                                        <li
                                                            key={`${source.documentId}-${source.documentName}`}
                                                            className="text-xs text-muted"
                                                        >
                                                            {source.documentName}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {message.pendingApprovals?.length > 0 && (
                                            <div className="mt-4 space-y-2 border-t border-border pt-3">
                                                {message.pendingApprovals.map((proposal) => (
                                                    <div key={proposal.approvalId} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                                                        <p className="text-xs font-semibold text-amber-800">
                                                            Approval required
                                                        </p>
                                                        <p className="mt-1 text-sm font-medium text-foreground">
                                                            {proposal.task?.title}
                                                        </p>
                                                        <button
                                                            type="button"
                                                            onClick={() => approveTask(message, proposal)}
                                                            disabled={approvingId === proposal.approvalId}
                                                            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
                                                        >
                                                            <CheckCircle2 size={15} />
                                                            {approvingId === proposal.approvalId
                                                                ? 'Creating task...'
                                                                : 'Approve task creation'}
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {message.role === 'assistant' && (
                                            <div className="mt-3 flex gap-3 border-t border-border pt-2 text-muted">
                                                <button
                                                    type="button"
                                                    aria-label={copiedMessageId === message.id ? 'Response copied' : 'Copy response'}
                                                    title={copiedMessageId === message.id ? 'Copied' : 'Copy response'}
                                                    onClick={() => copyResponse(message)}
                                                    className="inline-flex items-center gap-1 rounded-md p-1 hover:bg-slate-100"
                                                >
                                                    <Copy size={14} />
                                                    {copiedMessageId === message.id && <span className="text-xs">Copied</span>}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}

                            {isTyping && (
                                <div className="flex items-center gap-3">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-100 text-primary">
                                        <Bot size={19} />
                                    </div>

                                    <div className="rounded-2xl border border-border bg-gray-50 px-4 py-3 text-sm text-muted">
                                        Nexora AI is thinking...
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Chat input */}
                <div className="border-t border-border p-4 md:px-8 md:py-5">
                    <div className="mx-auto max-w-3xl">

                        <form
                            onSubmit={(event) => {
                                event.preventDefault()
                                sendMessage()
                            }}
                            className="flex items-end gap-2 rounded-2xl border border-border bg-white p-2 shadow-sm focus-within:border-purple-300"
                        >
                            <textarea
                                value={input}
                                onChange={(event) => setInput(event.target.value)}
                                onKeyDown={(event) => {
                                    if (
                                        event.key === 'Enter' &&
                                        !event.shiftKey
                                    ) {
                                        event.preventDefault()
                                        sendMessage()
                                    }
                                }}
                                placeholder="Message Nexora AI..."
                                rows={1}
                                className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-2 py-3 text-sm text-foreground outline-none placeholder:text-muted"
                            />

                            {isTyping ? (
                                <button
                                    type="button"
                                    onClick={stopGeneration}
                                    className="rounded-xl bg-red-500 p-3 text-white transition hover:bg-red-600"
                                    title="Stop generation"
                                >
                                    <Square size={18} fill="currentColor" />
                                </button>
                            ) : (
                                <button
                                    type="submit"
                                    disabled={!input.trim() || isLoadingMessages}
                                    className="rounded-xl bg-primary p-3 text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                                    title="Send message"
                                >
                                    <Send size={18} />
                                </button>
                            )}
                        </form>

                        <p className="mt-3 text-center text-xs text-muted">
                            Nexora AI can make mistakes. Verify important information.
                        </p>
                    </div>
                </div>

            </section>
        </div>
    )
}

export default AIWorkspace
