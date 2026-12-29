# Nexora AI Database Schema

## Existing application tables

The application uses MySQL-compatible existing tables:

- `users`
- `conversations`
- `messages`
- `tasks`
- `documents`
- `agents`

## Key ownership relationships

- Conversations reference `user_id`.
- Messages belong to conversations, and the controller verifies conversation ownership.
- Tasks reference `user_id`.
- Documents reference `user_id`.
- Agents reference `user_id`.

## Generated approval table

`ai_task_approvals` stores a SHA-256 approval-token hash, authenticated user ID, JSON task proposal, expiry timestamp and usage timestamp. Raw approval identifiers are not stored.

## Generated monitoring table

`ai_execution_logs` stores request ID, user ID, conversation ID, agent, model, status, timing metrics, token counts and safe error code. Raw prompts and private document content are intentionally excluded.

## Generated evaluation table

`ai_evaluation_results` stores test-case identifier, agent type, metric, score, pass/fail state, evaluation method and optional execution reference.

## Table creation

Monitoring and approval tables use `CREATE TABLE IF NOT EXISTS` and are created only when the corresponding service runs. Existing data is not deleted or overwritten.
