# Nexora AI Testing Report

## Executed test suites

- Frontend production build
- Frontend ESLint
- Backend JavaScript syntax
- Backend dependency audit
- Frontend dependency audit
- MCP integration tests
- Supervisor integration tests
- Guardrail integration tests
- SSE streaming integration tests
- AI monitoring integration tests
- Deterministic AI evaluation runner

## Verified results

The frontend build and lint passed. Frontend and backend dependency audits reported zero vulnerabilities. The monitoring suite, guardrail suite, deterministic evaluation suite, backend health smoke test, and registration/login/protected-profile smoke test passed.

The streaming suite passed on a prior run. The final rerun was blocked by Groq HTTP 429 quota. The MCP and supervisor suites passed earlier and were later blocked or limited during reruns by the same provider quota.

## Known provider limitation

Groq rate-limit responses can prevent live model tests. Quota errors are reported as provider/rate-limit failures rather than represented as successful integration tests.

## Not fully browser-automated

The complete desktop/tablet/mobile browser matrix requires the local frontend and backend to remain running and may require a user account and provider credentials.
