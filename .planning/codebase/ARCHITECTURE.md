<!-- refreshed: 2026-05-13 -->
# Architecture

**Analysis Date:** 2026-05-13

## System Overview

```text
┌──────────────────────────────────────────────────────────────────┐
│                    Browser (Next.js App Router)                   │
│                    `src/app/` — page route entries                │
├──────────────┬────────────────────────┬──────────────────────────┤
│  Chrome      │  Page View Components  │  Graph Views             │
│  `src/components/chrome/`             │  `src/components/graph/` │
│  AppShell    │  `src/components/pages/`  `src/components/dashboard/`
│  SideRail    │  ContractsView         │  Constellation           │
│  Topbar      │  CaveatsView           │  Graph3D / Galaxies      │
│  StatusBar   │  InvestigationView     │  Strata / City           │
│  CmdPalette  │  ProcessesView etc.    │                          │
│  SymbolInspector                      │                          │
└──────┬───────┴────────────────────────┴──────────────────────────┘
       │  all data via hooks only
       ▼
┌──────────────────────────────────────────────────────────────────┐
│                  Hook Layer  `src/lib/hooks.ts`                   │
│  useDashboard · useGraph · useProcesses · useContracts           │
│  useCommunities · useGuards · useCaveats · useActivity           │
│  useSymbolSearch · useSymbolSource · useUsages · useDependencies  │
└──────────────────────────┬───────────────────────────────────────┘
                           │  calls
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│                  API Client  `src/lib/api.ts`                     │
│  serverFetch() → REST /v1/*          (dashboard, repos, graph,   │
│                                       contracts, guards, caveats) │
│  callTool() / callToolJSON() → POST /v1/tools/<name>             │
│                                       (get_processes, search_symbols,
│                                        get_symbol_source, find_usages)
│  subscribeEvents() → SSE /v1/events  (live graph changes)        │
└──────────────────────────┬───────────────────────────────────────┘
                           │  HTTP / SSE
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│              Gortex Daemon  (external Go process)                 │
│              http://localhost:4747  (NEXT_PUBLIC_GORTEX_URL)      │
│              /v1/dashboard · /v1/graph · /v1/repos               │
│              /v1/contracts · /v1/communities · /v1/caveats        │
│              /v1/guards · /v1/activity · /v1/events (SSE)        │
│              /v1/tools/<name>  (MCP tool proxy)                   │
└──────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| `AppShell` | Root layout wrapper: composes Topbar, SideRail, main slot, SymbolInspector, StatusBar, CommandPalette, TweaksPanel | `src/components/chrome/AppShell.tsx` |
| `SideRail` | Left navigation; displays live counts from `useDashboard`; renders pinned symbols | `src/components/chrome/SideRail.tsx` |
| `Topbar` | Breadcrumbs, page heading bar | `src/components/chrome/Topbar.tsx` |
| `StatusBar` | Bottom bar: live connection status, node/edge/repo/caveat counts from `useDashboard` | `src/components/chrome/StatusBar.tsx` |
| `CommandPalette` | ⌘K modal: symbol search via `useSymbolSearch`, page jumps, recent search history | `src/components/chrome/CommandPalette.tsx` |
| `SymbolInspector` | Right-pane detail for a selected symbol: usages, dependencies, caveats, pin toggle | `src/components/chrome/SymbolInspector.tsx` |
| `TweaksPanel` | Settings overlay for theme / layout / density / scope — persisted in localStorage | `src/components/chrome/Tweaks.tsx` |
| `Dashboard` | Control Room page: KPIs, knowledge graph pulse, node kinds, language breakdown, caveats preview, process preview, repo cards, activity feed | `src/components/dashboard/Dashboard.tsx` |
| `GraphView` | Graph explorer: repo/kind filter panel + view mode toggle (Constellation / 3D) | `src/components/graph/GraphView.tsx` |
| `GraphConstellation` | 2D force-directed view using `@react-three/fiber` + `graphology` ForceAtlas2 | `src/components/graph/views/Constellation.tsx` |
| `Graph3D` | 3D graph view dispatcher for Galaxies / Strata / City sub-views | `src/components/graph/views/Graph3D.tsx` |
| Page views | One component per route under `src/components/pages/`; each calls only hooks from `src/lib/hooks.ts` | `src/components/pages/*.tsx` |

## Pattern Overview

**Overall:** Layered client-side React app with a strict data-flow rule: all server data enters through `src/lib/hooks.ts` only.

**Key Characteristics:**
- Pages are thin Next.js route entry points (`src/app/*/page.tsx`) that import a single View component — no data fetching logic inside page files.
- All async state is managed by a shared `useAsync` primitive in `hooks.ts`; every exported hook is a typed wrapper around it.
- Global UI state (inspector symbol, command palette open state, pinned symbols, user tweaks) is managed with Zustand stores in `src/lib/`.
- The Gortex daemon is treated as a black-box REST + MCP-tool backend; the frontend never calls MCP tools directly from components — only through `api.ts` helpers.
- The `'use client'` directive is applied at the component or hook level as needed; page files themselves are server components (no directive).

## Layers

**Route Layer:**
- Purpose: Next.js App Router entry points; one file per page
- Location: `src/app/*/page.tsx`
- Contains: A single default export that returns one View component
- Depends on: Nothing except the corresponding component import
- Used by: Next.js router

**Chrome Layer:**
- Purpose: Application shell — persistent navigation, inspector, overlays
- Location: `src/components/chrome/`
- Contains: `AppShell`, `SideRail`, `Topbar`, `StatusBar`, `CommandPalette`, `SymbolInspector`, `TweaksPanel`
- Depends on: Hooks (`useDashboard`, `useSymbolSearch`), Zustand stores (`useInspector`, `usePins`, `useTweaks`, `useCmdK`)
- Used by: `src/app/layout.tsx` — rendered once for the entire app

**View Layer:**
- Purpose: Full-page feature components, one per route
- Location: `src/components/dashboard/`, `src/components/graph/`, `src/components/pages/`
- Contains: Domain-specific UI, local filter/selection state
- Depends on: Hooks (data), primitives (UI atoms), Zustand stores (cross-page state)
- Used by: Route layer (`src/app/*/page.tsx`)

**Graph Rendering Layer:**
- Purpose: Interactive 2D/3D graph visualisation using WebGL
- Location: `src/components/graph/views/`
- Contains: `Constellation.tsx` (ForceAtlas2 + three.js), `Graph3D.tsx`, `Galaxies.tsx`, `Strata.tsx`, `City.tsx`, `layout.ts` (shared layout math), `three-common.tsx` (shared WebGL primitives)
- Depends on: `src/lib/types.ts` (graph types), `src/lib/inspector.ts` (click → inspector), `@react-three/fiber`, `graphology`
- Used by: `GraphView` component

**Hook Layer:**
- Purpose: Single gateway for all server data; exposes typed `Async<T>` wrappers
- Location: `src/lib/hooks.ts`
- Contains: `useDashboard`, `useRepos`, `useGraph`, `useProcesses`, `useProcessDetail`, `useSymbolSource`, `useSymbolSearch`, `useContracts`, `useContractValidation`, `useCommunities`, `useGuards`, `useCaveats`, `useActivity`, `useUsages`, `useDependencies`, `useRecentSearches`
- Depends on: `src/lib/api.ts`
- Used by: All View and Chrome components

**API Client Layer:**
- Purpose: HTTP abstraction over the Gortex daemon's `/v1/*` REST and `/v1/tools/*` MCP proxy
- Location: `src/lib/api.ts`
- Contains: `serverFetch()`, `callTool()`, `callToolJSON()`, named method wrappers for every endpoint, `subscribeEvents()` (SSE)
- Depends on: `NEXT_PUBLIC_GORTEX_URL`, `NEXT_PUBLIC_GORTEX_TOKEN` env vars
- Used by: `src/lib/hooks.ts` exclusively (escape hatches `callTool` / `callToolJSON` also exported)

**State Layer (Zustand stores):**
- Purpose: Lightweight global UI state that must survive page navigation without a server round-trip
- Location: `src/lib/`
- Contains:
  - `src/lib/inspector.ts` — currently-selected symbol (`InspectorSym | null`)
  - `src/lib/pins.ts` — user-pinned symbols (persisted in `localStorage` as `gortex:pins`)
  - `src/lib/tweaks.ts` — theme, layout, density, scope, graph style (persisted as `gortex:tweaks`)
  - `src/lib/cmdk.ts` — command palette open/close
- Used by: Chrome and View components

**Type / Schema Layer:**
- Purpose: TypeScript type definitions matching server-side Go structs
- Location: `src/lib/types.ts` (graph primitives), `src/lib/schema.ts` (UI-shaped endpoint types)
- Note: `schema.ts` types are kept narrow on purpose — pages consume them rather than raw MCP payloads

**Utility Layer:**
- Location: `src/lib/`
- Contains:
  - `src/lib/utils.ts` — `cn()`, `scopeOf()`, `isTestSymbol()`, `isVendoredSymbol()`
  - `src/lib/colors.ts` — `NODE_COLORS`, `EDGE_COLORS`, `LANGUAGE_COLORS` palettes
  - `src/lib/flow.ts` — `parseStepId()`, `crossLabel()` for process step rendering (shared by Processes and Investigations views)
  - `src/lib/caveat-advice.ts` — severity → advice text mapping
  - `src/lib/inspector.ts` — `InspectorSym` type + `useInspector` store
  - `src/lib/pins.ts` — `Pin` type + `usePins` store
  - `src/lib/cmdk.ts` — `useCmdK` store

**Primitive Components:**
- Purpose: Shared UI atoms used by multiple views
- Location: `src/components/primitives/`
- Contains: `Icon.tsx`, `Caveat.tsx` (`CaveatBadge`), `Charts.tsx` (`KindRing`, `HBar`, `StackedBar`), `CodeBlock.tsx`, `FlowSteps.tsx`

**Shadcn UI Components:**
- Purpose: Low-level Radix-based UI building blocks
- Location: `src/components/ui/`
- Contains: `badge.tsx`, `button.tsx`, `card.tsx`, `input.tsx`, `scroll-area.tsx`, `separator.tsx`, `sheet.tsx`, `table.tsx`, `tabs.tsx`, `tooltip.tsx`

## Data Flow

### Primary Request Path (page load)

1. Next.js router matches `/some-route` → `src/app/some-route/page.tsx`
2. Page renders e.g. `<ContractsView />` from `src/components/pages/ContractsView.tsx`
3. View calls `useContracts()` from `src/lib/hooks.ts`
4. `useContracts` calls `useAsync(() => api.contracts())` — sets `loading: true`
5. `api.contracts()` calls `serverFetch('/v1/contracts')` in `src/lib/api.ts`
6. `serverFetch` issues `fetch('http://localhost:4747/v1/contracts', { headers: authHeaders() })`
7. Gortex daemon responds; `api.contracts()` returns `{ contracts: Contract[] }`
8. `useAsync` updates `data`, `loading: false`; View re-renders with live data

### MCP Tool Call Path (symbol detail, search)

1. Component calls e.g. `useSymbolSource(id)` from `src/lib/hooks.ts`
2. Hook calls `api.getSymbolSource(id)` in `src/lib/api.ts`
3. `getSymbolSource` calls `callTool('get_symbol_source', { id, context_lines: 20 })`
4. `callTool` issues `POST /v1/tools/get_symbol_source` with `{ arguments: { id, context_lines } }`
5. Daemon proxies to the MCP tool and returns `{ content: [{ type, text }], isError? }`
6. `getSymbolSource` parses the JSON text, applies brace-balancing clip (`clipByBraces`), returns source string

### SSE Live-Update Path

1. `api.subscribeEvents(callback)` opens `EventSource` on `GET /v1/events`
2. Daemon emits `graph_change` events after each file re-index
3. `api.ts` parses events as `GraphChangeEvent` and calls the provided callback
4. Callers (e.g., StatusBar or any component that wants live invalidation) trigger `refetch()` from their `useAsync` result

### Symbol Inspector Cross-Page Flow

1. User clicks a node in `GraphConstellation` or a row in any View
2. Component calls `useInspector(s => s.setSym)` with an `InspectorSym` object
3. `useInspector` Zustand store updates; `SymbolInspector` (in `AppShell`) re-renders
4. `SymbolInspector` calls `useUsages(sym.id)` and `useDependencies(sym.id)` to lazily fetch graph edges

**State Management:**
- Server data: `useAsync` (internal to `hooks.ts`) — fetch on mount, refetch on dep change
- Cross-component UI state: Zustand stores (no React Context, no Redux)
- User preferences: Zustand `persist` middleware → `localStorage`
- Search history: `localStorage` key `gortex:recents`, managed by `useRecentSearches`

## Key Abstractions

**`useAsync<T>`:**
- Purpose: Internal base hook — runs an async fetcher, tracks `data / loading / error`, exposes `refetch()`
- Location: `src/lib/hooks.ts` (not exported — consumed only by exported hooks)
- Pattern: tick-based stale-result cancellation via `useRef`

**`api` object:**
- Purpose: Single typed interface to the Gortex daemon — all HTTP calls go through here
- Location: `src/lib/api.ts`
- Pattern: Plain object of async functions; `serverFetch` and `callTool` are internal helpers

**`InspectorSym`:**
- Purpose: Minimal shape needed to open the right-pane inspector from any source (graph click, search result, pinned item)
- Location: `src/lib/inspector.ts`

**`Async<T>` return type:**
- Purpose: Consistent `{ data, loading, error, refetch }` shape returned by every hook
- Location: `src/lib/hooks.ts` (type `Async<T>`)

## Entry Points

**Root Layout:**
- Location: `src/app/layout.tsx`
- Triggers: Every page request
- Responsibilities: Sets fonts, metadata, wraps children in `<AppShell>`

**Dashboard Page:**
- Location: `src/app/page.tsx`
- Triggers: Route `/`
- Responsibilities: Renders `<Dashboard />`

**Each feature page:**
- Locations: `src/app/{graph,search,communities,processes,contracts,services,investigations,caveats,guards}/page.tsx`
- Responsibilities: Renders exactly one View component; no data-fetching logic

## Architectural Constraints

- **Data access rule:** Pages must consume data through `src/lib/hooks.ts` only. Direct `fetch` calls or fixture imports from components are explicitly forbidden (per `AGENTS.md`).
- **No mocked data:** `lib/seed.ts` has been deleted. Every page reads from `/v1/*`.
- **Client/server boundary:** Page files are server components by default. `'use client'` is applied at the component or hook level. `hooks.ts` starts with `'use client'`.
- **Global state:** Four Zustand stores in `src/lib/` (`useInspector`, `usePins`, `useTweaks`, `useCmdK`). No React Context used for state.
- **Circular imports:** None detected. The dependency direction is strict: `app/ → components/ → lib/hooks → lib/api → lib/types|schema`.
- **Threading:** Single-threaded browser event loop. WebGL rendering in `@react-three/fiber` uses `requestAnimationFrame`.
- **Graph rendering limits:** `Constellation.tsx` caps at `MAX_NODES = 1600` and `MAX_EDGES = 3000` before rendering to maintain performance.

## Anti-Patterns

### Direct fetch in components

**What happens:** A component imports `fetch` or calls `/v1/*` directly without going through `src/lib/hooks.ts`.
**Why it's wrong:** Bypasses the typed hook layer; breaks the contract defined in `AGENTS.md`; duplicates error/loading state logic.
**Do this instead:** Add a new hook to `src/lib/hooks.ts` wrapping `api.*`, then call the hook from the component.

### Adding a new endpoint gap in the frontend

**What happens:** A page needs data not exposed by any `/v1/*` endpoint, so a developer pushes a workaround (fixture, hardcoded value, or direct MCP call) into a component.
**Why it's wrong:** Violates the no-mocked-data rule; creates divergence between UI state and actual graph state.
**Do this instead:** Add the endpoint in the Go server, expose it through `api.ts`, then wrap it in a hook in `hooks.ts`.

## Error Handling

**Strategy:** Each `useAsync` call surfaces `error: string | null`. Components render an inline error message when `error && !data`. No global error boundary is used.

**Patterns:**
- `serverFetch` throws `Error(`Server API error ${status}: ${text}`)` on non-2xx responses.
- `callTool` checks `data.isError` and throws; `callToolJSON` wraps with a JSON parse fallback.
- Individual `api.*` methods that call `callToolJSON` have `try/catch` returning `null` so the UI degrades gracefully rather than crashing.

## Cross-Cutting Concerns

**Logging:** `console` only; no structured logging library.
**Validation:** Runtime type-checking is absent; types are TypeScript compile-time only. `schema.ts` types are kept narrow to reduce surface area.
**Authentication:** Optional bearer token via `NEXT_PUBLIC_GORTEX_TOKEN`; passed as `Authorization: Bearer` header on every `serverFetch` and as a query param on the SSE `EventSource`.
**Theming:** CSS custom properties driven by `data-theme` and `data-density` attributes on `<html>`, toggled by `useTweaks`.

---

*Architecture analysis: 2026-05-13*
