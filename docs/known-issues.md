# Nexora AI Known Issues

## External provider limitations

- Groq live AI calls can return HTTP 429 when provider quota is exhausted.
- Live Gemini/Chroma tests depend on locally running ChromaDB and valid provider credentials.
- Browser provider testing was blocked when the Groq quota was unavailable.

## Known product limitations

- External integrations are presentation-only and clearly label setup as unavailable.
- Settings profile/password controls are not implemented as backend account operations.
- Notification delivery is not implemented.
- Agent execution history is not available.
- Appearance preference is browser-local and not an application-wide server theme.
- The task approval UI is added, but live model-triggered approval should receive one final browser demonstration with available Groq quota.

## Fixed in this audit

- CORS mismatch for 127.0.0.1 frontend development.
- Missing label/input associations in authentication, task and agent forms.
- AI stream API URL hardcoding.
- Frontend lint error in SSE error parsing.
- Upload 413/400 error handling.
- Production JWT startup guard.
- Public and private environment placeholder files.

## Production readiness

Ready for local deployment-style testing and documentation review. External hosting, live credentials, HTTPS, persistent private document storage and provider quota are manual deployment prerequisites.
