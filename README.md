# Nexora AI

Nexora AI is an enterprise knowledge and task intelligence platform built with React, Node.js, Express, MySQL, Groq, Gemini embeddings, ChromaDB, LangGraph and MCP.

## Overview

The application combines authenticated workspace management with document-grounded AI, supervisor routing, MCP task operations, human approval, real-time SSE streaming, guardrails and execution analytics.

## Features

- User registration, login, JWT authentication and logout
- Dashboard, tasks, agents, integrations, analytics and settings
- PDF/TXT document upload and user-scoped knowledge retrieval
- Multi-agent Supervisor, RAG, Tool and General routing
- MCP stdio tools for knowledge search and task operations
- Task creation proposals requiring authenticated human approval
- Streaming chat with cancellation
- Prompt-injection and secret-output guardrails
- MySQL AI execution logs and evaluation results
- Real Analytics API data and workspace metrics

## Technology stack

- Frontend: React 19, Vite, Tailwind CSS, Recharts
- Backend: Node.js ES modules, Express 5
- Database: MySQL with `mysql2/promise`
- AI: Groq `openai/gpt-oss-120b`
- Embeddings: Gemini `gemini-embedding-001`
- Vector database: ChromaDB
- Orchestration: LangChain/LangGraph
- Protocol: Model Context Protocol 2.6.0
- Validation: Zod

## Architecture

The browser communicates with Express through Axios or POST Fetch streaming. Express validates JWT authentication and conversation ownership, then invokes LangGraph.

The Supervisor routes a request to RAG, Tool or General. RAG uses Gemini embeddings and user-filtered ChromaDB retrieval. Tool uses a per-authenticated-user MCP stdio process. General answers ordinary questions directly with Groq.

See [architecture documentation](docs/architecture.md) for the full data flow.

## Prerequisites

- Node.js 20 or newer
- npm
- MySQL
- ChromaDB
- Groq API key
- Google/Gemini API key

## Installation

```powershell
Set-Location "C:\xampp\htdocs\PROJECT\GenAI\Nexora AI\client"
npm install

Set-Location "..\server"
npm install
```

## Environment setup

Copy the placeholder environment files:

```powershell
Copy-Item .env.example .env
Copy-Item server\.env.example server\.env
```

Update MySQL, JWT, Groq, Gemini and ChromaDB values. Never commit `.env` or real credentials.

## Database setup

Create the MySQL database and existing Nexora tables before starting the application. Monitoring and approval tables are created safely by the application when used.

```sql
CREATE DATABASE nexora_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

The existing application uses `users`, `conversations`, `messages`, `tasks`, `documents`, `agents`, plus generated `ai_task_approvals`, `ai_execution_logs`, and `ai_evaluation_results` tables.

## ChromaDB setup

Start ChromaDB separately and configure `CHROMA_URL`:

```text
CHROMA_URL=http://127.0.0.1:8000
CHROMA_COLLECTION=nexora_company_knowledge
```

## Start the application

Backend:

```powershell
Set-Location "C:\xampp\htdocs\PROJECT\GenAI\Nexora AI\server"
npm run dev
```

Frontend:

```powershell
Set-Location "C:\xampp\htdocs\PROJECT\GenAI\Nexora AI\client"
npm run dev
```

Default development URLs:

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`

## Testing

```powershell
Set-Location "C:\xampp\htdocs\PROJECT\GenAI\Nexora AI\server"
npm run test:guardrails
npm run test:streaming
npm run test:supervisor
npm run test:mcp
npm run test:monitoring
npm run evaluate:ai
npm audit
```

Frontend:

```powershell
Set-Location "C:\xampp\htdocs\PROJECT\GenAI\Nexora AI\client"
npm run lint
npm run build
npm audit
```

## API overview

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/ai/chat`
- `POST /api/ai/chat/stream`
- `POST /api/ai/approvals/:approvalId/confirm`
- `GET /api/analytics/ai/overview`
- `GET /api/analytics/ai/usage`
- `GET /api/analytics/ai/agents`
- `GET /api/analytics/ai/evaluations`
- `/api/conversations`, `/api/documents`, `/api/tasks`, `/api/agents`

Detailed API documentation is available in [docs/api-documentation.md](docs/api-documentation.md).

## Database design

See [docs/database-schema.md](docs/database-schema.md).

## Security

- JWT authentication
- bcrypt password hashes
- Parameterized MySQL queries
- User-scoped document/task/conversation access
- Zod input and output validation
- Secret-output sanitization
- MCP registered-tool allowlist
- Explicit task-creation approval
- Per-user/per-IP chat and approval rate limits

## Screenshots

Add registration, dashboard, AI workspace, knowledge base, task approval, analytics, and mobile screenshots to this section for submission.

## Future improvements

- Dedicated approval controls in the React chat UI
- Persistent distributed rate limiting
- External OAuth integrations
- Broader model-based evaluation
- Database migration tooling
- Centralized structured logging

## Demonstration sequence

1. Register and log in.
2. Open the dashboard and analytics pages.
3. Upload a PDF or TXT policy document.
4. Ask a company-policy question and verify sources.
5. Ask a general programming question.
6. Retrieve tasks through MCP.
7. Request explicit task creation and confirm the approval endpoint.
8. Demonstrate streaming and Stop Generation.

## Documentation

- [Architecture](docs/architecture.md)
- [Database schema](docs/database-schema.md)
- [API documentation](docs/api-documentation.md)
- [Testing report](docs/testing-report.md)
- [Deployment guide](docs/deployment-guide.md)