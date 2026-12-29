# Nexora AI API Documentation

All protected endpoints require `Authorization: Bearer <JWT>`.

## Authentication

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

## AI

- `POST /api/ai/chat`
- `POST /api/ai/chat/stream`
- `POST /api/ai/approvals/:approvalId/confirm`

Chat request:

```json
{
  "conversationId": "123",
  "message": "What is our leave policy?"
}
```

The chat response preserves `assistantMessage`, `sources`, and `execution`, and adds `pendingApprovals` when task approval is required.

The stream endpoint sends SSE events:

- `start`
- `status`
- `token`
- `metadata`
- `done`
- `error`

## Conversations

- `GET /api/conversations`
- `POST /api/conversations`
- `GET /api/conversations/:id/messages`
- `POST /api/conversations/:id/messages`
- `PUT /api/conversations/:id`
- `DELETE /api/conversations/:id`

## Tasks

- `GET /api/tasks`
- `POST /api/tasks`
- `PUT /api/tasks/:id`
- `DELETE /api/tasks/:id`

## Documents

- `GET /api/documents`
- `POST /api/documents/upload`
- `DELETE /api/documents/:id`

Uploads accept PDF/TXT files up to 10 MB.

## Agents

- `GET /api/agents`
- `POST /api/agents`
- `PUT /api/agents/:id`
- `DELETE /api/agents/:id`

## Analytics

- `GET /api/analytics/ai/overview?period=7d`
- `GET /api/analytics/ai/usage?period=7d`
- `GET /api/analytics/ai/agents?period=7d`
- `GET /api/analytics/ai/evaluations?page=1&limit=20`
