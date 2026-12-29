# Nexora AI Deployment Guide

No hosting provider or paid resources are assumed.

## Recommended architecture

- Frontend: static Vite hosting
- Backend: Node.js host with persistent process support
- Database: managed or self-hosted MySQL
- Vector database: persistent ChromaDB service
- Documents: persistent private object storage or volume
- Reverse proxy: HTTPS with SSE buffering disabled

## Frontend build

Set `VITE_API_URL` to the public backend API URL, including `/api`.

```powershell
Set-Location client
npm install
npm run build
```

Deploy `client/dist` to a static host.

## Backend

Use Node 20 or newer and run:

```powershell
Set-Location server
npm install --omit=dev
npm start
```

Set all placeholder values from `.env.example`. Require a strong `JWT_SECRET`.

## Reverse proxy

Disable buffering for `/api/ai/chat/stream`:

```nginx
proxy_buffering off;
proxy_cache off;
proxy_set_header Connection '';
proxy_http_version 1.1;
chunked_transfer_encoding off;
```

## CORS

Set `CLIENT_URL` to the deployed frontend origin. Multiple comma-separated origins are supported.

## Persistent storage

Back up MySQL and ChromaDB. Store uploaded PDF/TXT files on a private persistent volume or replace local disk storage with private object storage before horizontal scaling.

## Health checks

- `GET /api/health`
- `GET /api/health/chroma`

## Remaining deployment steps

The deployer must provide:

- Hosting account
- Production MySQL credentials
- Groq credentials
- Gemini credentials
- ChromaDB endpoint
- HTTPS domains
- Private document storage
