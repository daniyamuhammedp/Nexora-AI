# Nexora AI Architecture

## System overview

```mermaid
flowchart LR
    Browser[React and Vite] -->|JWT Axios or Fetch SSE| Express[Express API]
    Express --> Auth[JWT Middleware]
    Express --> Ownership[Conversation and Data Ownership]
    Express --> Graph[LangGraph Supervisor]

    Graph --> Supervisor[Supervisor Agent]
    Supervisor --> RAG[RAG Agent]
    Supervisor --> Tools[Tool Agent]
    Supervisor --> General[General Agent]

    RAG --> Gemini[Gemini Embeddings]
    RAG --> Chroma[ChromaDB]
    Tools --> MCPClient[MCP Client]
    MCPClient --> MCPServer[MCP Stdio Server]
    MCPServer --> MySQL[MySQL]
    MCPServer --> Retriever[Scoped Retriever]

    Express --> MySQL
    General --> Groq[Groq LLM]
    RAG --> Groq
    Tools --> Groq
    Express --> SSE[SSE Response Stream]
    SSE --> Browser
```

## Request flow

1. The React frontend sends a JWT and chat payload.
2. The auth middleware verifies the token.
3. Zod validates the chat request.
4. Conversation ownership is checked in MySQL.
5. LangGraph runs the Supervisor.
6. The selected RAG, Tool or General agent executes once.
7. The answer is sanitized and validated.
8. SSE or JSON mode persists the completed messages.

## Supervisor architecture

The Supervisor calls Groq with forced structured routing. It validates `rag`, `tool`, or `general` with Zod. Invalid or unavailable routing falls back safely to General.

## RAG pipeline

TXT/PDF text is extracted and chunked. Gemini generates document embeddings. ChromaDB stores snake-case `user_id` and `document_id` metadata. Retrieval always applies a user filter. Retrieved text is wrapped in an untrusted evidence boundary.

## MCP architecture

The backend starts a separate MCP stdio server for the authenticated user and sets only the server context user ID. MCP tools are:

- `search_knowledge`
- `get_tasks`
- `create_task`

`create_task` creates a proposal and approval record; it does not insert a task until the confirmation endpoint succeeds.

## Streaming

The `/api/ai/chat/stream` endpoint streams Groq content chunks over SSE. The server accumulates the complete answer and inserts it only after successful completion. Client disconnect aborts the workflow and prevents an incomplete assistant response.

## Monitoring

The monitoring module writes only request metadata, timing, token counts, status, selected agent and safe error codes. It does not store prompts or document text.
