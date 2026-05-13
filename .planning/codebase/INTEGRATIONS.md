# External Integrations

**Analysis Date:** 2026-05-13

## APIs & External Services

**Gortex Code Analysis Server:**
- Gortex daemon - Central backend that provides all application data via HTTP REST API
  - SDK/Client: Custom fetch wrapper in `src/lib/api.ts` (`api` object, `serverFetch`, `callTool`)
  - Auth: `NEXT_PUBLIC_GORTEX_TOKEN` (optional bearer token; unauthenticated by default on localhost)
  - Base URL: `NEXT_PUBLIC_GORTEX_URL` or `NEXT_PUBLIC_GORTEX_WEB_URL` (default: `http://localhost:4747`)
  - Endpoints consumed: `/v1/health`, `/v1/stats`, `/v1/dashboard`, `/v1/repos`, `/v1/graph`, `/v1/processes`, `/v1/contracts`, `/v1/contracts/validate`, `/v1/communities`, `/v1/guards`, `/v1/caveats`, `/v1/activity`, `/v1/tools/*`, `/v1/events` (SSE)

**MCP Tool Endpoints (proxied through Gortex server):**
- All called via `POST /v1/tools/{name}` with `{ arguments: {...} }` body
  - `search_symbols` - BM25 symbol search
  - `get_symbol` - Full symbol detail
  - `get_symbol_source` - Source text for a symbol by ID
  - `get_processes` - Process detail with step IDs
  - `find_usages` - Reverse edge walk
  - `get_dependencies` - Forward edge walk
  - `get_dependents` - Dependent edge walk
  - `get_callers` - Caller subgraph
  - `get_call_chain` - Call chain subgraph
  - `index_health` - Index health metrics
  - Implementation: `src/lib/api.ts` (`callTool`, `callToolJSON`)

## Data Storage

**Databases:**
- None — the frontend has no direct database connection. All persistent data lives in the Gortex daemon's graph store (accessed via `/v1/*` HTTP API).

**File Storage:**
- Local filesystem only (static assets in `public/`)

**Caching:**
- None server-side. Client-side: React `useState` in `useAsync` (`src/lib/hooks.ts`) holds in-memory cache per component mount. No shared cache layer.

## Authentication & Identity

**Auth Provider:**
- Optional bearer token (`NEXT_PUBLIC_GORTEX_TOKEN`) injected into every request via `Authorization: Bearer <token>` header
- Implementation: `src/lib/api.ts` — `authHeaders()` function
- When token is unset (empty string), requests are sent unauthenticated (default localhost mode)
- SSE connection passes token as `?token=` query parameter: `src/lib/api.ts` — `subscribeEvents()`

## Real-Time / Event Streaming

**Server-Sent Events (SSE):**
- Endpoint: `GET /v1/events` on the Gortex server
- Event type: `graph_change` — fires when indexed files change
- Client: `src/lib/api.ts` — `api.subscribeEvents(callback)` returns an `EventSource`
- Payload type: `GraphChangeEvent` defined in `src/lib/types.ts`
- Used by: activity feed and live graph invalidation

## Monitoring & Observability

**Error Tracking:**
- Not detected — no Sentry, Datadog, or similar SDK present

**Logs:**
- Browser console only; no structured logging library

## CI/CD & Deployment

**Hosting:**
- Not explicitly configured — Next.js `next start` targets a Node.js server

**CI Pipeline:**
- GitHub Actions (`.github/` directory likely present based on `dependabot` merge commits in git history)

## Environment Configuration

**Required env vars (none are strictly required — all have defaults):**
- `NEXT_PUBLIC_GORTEX_URL` — Gortex server base URL (default: `http://localhost:4747`)
- `NEXT_PUBLIC_GORTEX_WEB_URL` — Alternative URL env var (fallback before hardcoded default)
- `NEXT_PUBLIC_GORTEX_TOKEN` — Bearer token for authenticated deployments (default: empty/unauthenticated)

**Secrets location:**
- `.env.local` — local dev overrides (not committed); template at `.env.local.example`

## Webhooks & Callbacks

**Incoming:**
- None — this is a pure frontend application

**Outgoing:**
- None — all communication is outbound fetch/SSE to the Gortex server

## Browser APIs

**localStorage:**
- Key: `gortex:recents` — stores recent search history (up to 8 entries)
- Implementation: `src/lib/hooks.ts` — `useRecentSearches()`, `readRecents()`
- Format: `RecentSearch[]` (`{ q, kind, hits, ts }`)

---

*Integration audit: 2026-05-13*
