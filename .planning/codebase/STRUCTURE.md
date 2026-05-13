# Codebase Structure

**Analysis Date:** 2026-05-13

## Directory Layout

```
web/                          # repo root
├── src/
│   ├── app/                  # Next.js App Router — route entry points only
│   │   ├── layout.tsx        # Root layout: fonts, metadata, <AppShell> wrapper
│   │   ├── page.tsx          # Route / → <Dashboard />
│   │   ├── globals.css       # Global CSS custom properties, resets, utility classes
│   │   ├── favicon.ico
│   │   ├── graph/page.tsx    # Route /graph → <GraphView />
│   │   ├── search/page.tsx   # Route /search → <SearchView />
│   │   ├── communities/page.tsx
│   │   ├── processes/page.tsx
│   │   ├── contracts/page.tsx
│   │   ├── services/page.tsx
│   │   ├── investigations/page.tsx
│   │   ├── caveats/page.tsx
│   │   └── guards/page.tsx
│   │
│   ├── components/
│   │   ├── chrome/           # Persistent app shell — rendered once for all routes
│   │   │   ├── AppShell.tsx  # Root layout component: composes all chrome pieces
│   │   │   ├── SideRail.tsx  # Left navigation with live counts + pinned symbols
│   │   │   ├── Topbar.tsx    # Top bar with breadcrumbs
│   │   │   ├── StatusBar.tsx # Bottom bar: connection state, live graph metrics
│   │   │   ├── CommandPalette.tsx  # ⌘K search overlay
│   │   │   ├── SymbolInspector.tsx # Right-pane symbol detail panel
│   │   │   ├── Tweaks.tsx    # Settings overlay panel
│   │   │   ├── nav.ts        # NAV array and PAGE_CRUMBS config
│   │   │   └── path.ts       # pageIdFromPath() helper
│   │   │
│   │   ├── dashboard/        # Dashboard / Control Room page
│   │   │   └── Dashboard.tsx # Full dashboard component (KPIs, charts, previews)
│   │   │
│   │   ├── graph/            # Graph explorer page
│   │   │   ├── GraphView.tsx # Repo/kind filter panel + view mode toggle
│   │   │   └── views/        # WebGL/SVG graph rendering engines
│   │   │       ├── Constellation.tsx  # 2D ForceAtlas2 layout via graphology + three.js
│   │   │       ├── Graph3D.tsx        # 3D view dispatcher (Galaxies/Strata/City)
│   │   │       ├── Galaxies.tsx       # 3D galaxy-cluster view (@react-three/fiber)
│   │   │       ├── Strata.tsx         # Layered SVG graph view
│   │   │       ├── City.tsx           # City-block SVG graph view
│   │   │       ├── ThreeDThumb.tsx    # Thumbnail for 3D mode selector
│   │   │       ├── layout.ts          # Shared layout math (degree, repo bucketing, ForceAtlas2 helpers)
│   │   │       └── three-common.tsx   # Shared WebGL primitives (LineSegs, PointsCloud, TopLabels)
│   │   │
│   │   ├── pages/            # Full-page feature View components (one per route)
│   │   │   ├── CaveatsView.tsx
│   │   │   ├── CommunitiesView.tsx
│   │   │   ├── ContractsView.tsx
│   │   │   ├── GuardsView.tsx
│   │   │   ├── InvestigationView.tsx
│   │   │   ├── ProcessesView.tsx
│   │   │   ├── SearchView.tsx
│   │   │   └── ServicesView.tsx
│   │   │
│   │   ├── primitives/       # Shared UI atoms used across multiple views
│   │   │   ├── Icon.tsx      # Icon renderer
│   │   │   ├── Caveat.tsx    # CaveatBadge component
│   │   │   ├── Charts.tsx    # KindRing, HBar, StackedBar SVG charts
│   │   │   ├── CodeBlock.tsx # Syntax-highlighted source code display
│   │   │   └── FlowSteps.tsx # Process/investigation step tree renderer
│   │   │
│   │   └── ui/               # Shadcn/Radix low-level UI components
│   │       ├── badge.tsx
│   │       ├── button.tsx
│   │       ├── card.tsx
│   │       ├── input.tsx
│   │       ├── scroll-area.tsx
│   │       ├── separator.tsx
│   │       ├── sheet.tsx
│   │       ├── table.tsx
│   │       ├── tabs.tsx
│   │       └── tooltip.tsx
│   │
│   └── lib/                  # All data, state, and utility logic
│       ├── hooks.ts          # THE data layer: every exported hook maps to one /v1/* endpoint
│       ├── api.ts            # HTTP client for Gortex daemon (serverFetch + callTool)
│       ├── schema.ts         # UI-shaped TypeScript types matching /v1/* endpoint shapes
│       ├── types.ts          # Graph primitive types (GortexNode, GortexEdge, GraphData, etc.)
│       ├── inspector.ts      # useInspector Zustand store — currently-selected symbol
│       ├── pins.ts           # usePins Zustand store — user-pinned symbols (localStorage)
│       ├── tweaks.ts         # useTweaks Zustand store — theme/layout prefs (localStorage)
│       ├── cmdk.ts           # useCmdK Zustand store — command palette open state
│       ├── colors.ts         # NODE_COLORS, EDGE_COLORS, LANGUAGE_COLORS palettes
│       ├── flow.ts           # parseStepId(), crossLabel() — shared by Processes + Investigations
│       ├── caveat-advice.ts  # Severity → advice text for SymbolInspector + CaveatsView
│       └── utils.ts          # cn(), scopeOf(), isTestSymbol(), isVendoredSymbol()
│
├── public/                   # Static assets served at /
├── .planning/                # GSD planning documents (not deployed)
│   └── codebase/             # Codebase analysis documents
├── .claude/                  # Claude agent skills
├── .github/                  # GitHub workflows and issue templates
├── next.config.ts            # Next.js config (minimal — no special overrides)
├── tsconfig.json             # TypeScript config with `@/` path alias → `src/`
├── components.json           # Shadcn UI component registry config
├── postcss.config.mjs        # PostCSS config (Tailwind)
├── package.json
├── package-lock.json
├── AGENTS.md                 # Canonical data-flow rules for AI agents
└── Makefile
```

## Directory Purposes

**`src/app/`:**
- Purpose: Next.js App Router page entries. Every file is a minimal server component that imports exactly one View or layout component.
- Contains: `layout.tsx`, one `page.tsx` per route, `globals.css`, `favicon.ico`
- Key rule: No data-fetching logic belongs here. These files are routers, not views.

**`src/components/chrome/`:**
- Purpose: The persistent application shell — rendered once by `layout.tsx` and visible on every route.
- Contains: `AppShell`, `SideRail`, `Topbar`, `StatusBar`, `CommandPalette`, `SymbolInspector`, `TweaksPanel`
- Key files: `src/components/chrome/AppShell.tsx`, `src/components/chrome/nav.ts`

**`src/components/dashboard/`:**
- Purpose: The Dashboard (Control Room) page component. Isolated from other views because of its breadth and chart sub-components.
- Key file: `src/components/dashboard/Dashboard.tsx`

**`src/components/graph/`:**
- Purpose: Graph explorer UI — the filter panel wrapper (`GraphView.tsx`) and four rendering engines in `views/`.
- Key files: `src/components/graph/GraphView.tsx`, `src/components/graph/views/Constellation.tsx`, `src/components/graph/views/layout.ts`

**`src/components/pages/`:**
- Purpose: One full-page View component per feature route (except dashboard and graph which have dedicated directories).
- Contains: `CaveatsView`, `CommunitiesView`, `ContractsView`, `GuardsView`, `InvestigationView`, `ProcessesView`, `SearchView`, `ServicesView`

**`src/components/primitives/`:**
- Purpose: Reusable UI atoms shared across two or more Views. Do not contain routing or data-fetching logic.
- Contains: `Icon`, `CaveatBadge`, chart primitives (`KindRing`, `HBar`, `StackedBar`), `CodeBlock`, `FlowSteps`

**`src/components/ui/`:**
- Purpose: Shadcn/Radix component library stubs. Auto-generated or manually added via `shadcn` CLI.
- Generated: Partially (shadcn CLI). Committed: Yes.

**`src/lib/`:**
- Purpose: All non-component logic — data hooks, API client, Zustand stores, type definitions, shared utilities.
- Key constraint: Components must not bypass this layer to call `fetch` or import fixtures.

**`public/`:**
- Purpose: Static files served directly by Next.js.

**`.planning/codebase/`:**
- Purpose: AI-agent codebase analysis documents (not deployed, not imported by source).
- Generated: Yes (by GSD mapper). Committed: Yes.

## Naming Conventions

**Files:**
- React components: PascalCase, `.tsx` — e.g., `AppShell.tsx`, `ContractsView.tsx`
- Non-component TypeScript modules: camelCase, `.ts` — e.g., `hooks.ts`, `api.ts`, `schema.ts`
- Shadcn UI components: kebab-case, `.tsx` — e.g., `scroll-area.tsx`
- Layout/config: camelCase — e.g., `layout.ts` (inside `views/`)

**Directories:**
- Feature groupings: lowercase — `chrome/`, `pages/`, `primitives/`, `ui/`, `views/`
- Route segments: lowercase — `graph/`, `contracts/`, `investigations/`

**Exports:**
- Named exports only throughout `src/lib/`. Each hook is exported by name from `hooks.ts`.
- Default exports only for React components (required by Next.js page convention for `app/*/page.tsx`; View components also use default-compatible named exports).

## Key File Locations

**Entry Points:**
- `src/app/layout.tsx`: Root layout — the single place `AppShell` is mounted
- `src/app/page.tsx`: Dashboard route `/`

**Data Layer (read these first when adding any new feature):**
- `src/lib/hooks.ts`: All data-fetching hooks — extend here to expose new endpoints
- `src/lib/api.ts`: HTTP client — add new `api.*` methods here when the server gains endpoints
- `src/lib/schema.ts`: UI-shaped types — add new types here matching new `/v1/*` response shapes
- `src/lib/types.ts`: Graph primitive types (node, edge, graph data)

**Global State:**
- `src/lib/inspector.ts`: Selected symbol state
- `src/lib/pins.ts`: Pinned symbols (localStorage-persisted)
- `src/lib/tweaks.ts`: Theme/layout/density preferences (localStorage-persisted)
- `src/lib/cmdk.ts`: Command palette open state

**Navigation Config:**
- `src/components/chrome/nav.ts`: `NAV` array and `PAGE_CRUMBS` — update when adding a new route

**Shared Utilities:**
- `src/lib/utils.ts`: `cn()`, `scopeOf()`, symbol-path classifiers
- `src/lib/flow.ts`: Process step ID parsing (`parseStepId`) — used by both `ProcessesView` and `InvestigationView`
- `src/lib/colors.ts`: Node/edge/language color palettes

**Graph Layout Math:**
- `src/components/graph/views/layout.ts`: `computeDegree`, `groupByRepo`, `layoutRepos`, `sampleTopPerRepo`, `seededRng`

## Where to Add New Code

**New page/route:**
1. Create `src/app/<route>/page.tsx` — default export renders `<YourView />`
2. Create `src/components/pages/YourView.tsx` — the full View component
3. Add entry to `NAV` array in `src/components/chrome/nav.ts`
4. If the page needs new data, add the endpoint to the Go server, then add `api.*` method to `src/lib/api.ts`, then add `useYourHook()` to `src/lib/hooks.ts`
5. Add types to `src/lib/schema.ts`

**New data hook:**
- Add to `src/lib/hooks.ts` as `export function useXxx(): Async<T>` wrapping `useAsync(() => api.xxx())`
- Add the corresponding `api.xxx` method in `src/lib/api.ts`
- Add the response type to `src/lib/schema.ts`

**New shared UI atom (used by 2+ views):**
- Add to `src/components/primitives/`

**New graph view mode:**
- Implement in `src/components/graph/views/` as a new `.tsx` file
- Import and add a toggle button in `src/components/graph/GraphView.tsx`
- Reuse layout helpers from `src/components/graph/views/layout.ts` and WebGL primitives from `src/components/graph/views/three-common.tsx`

**New Zustand store:**
- Add a new file in `src/lib/` following the pattern in `inspector.ts` (no persist) or `pins.ts` (localStorage persist)

**Utilities shared across lib modules:**
- Add to `src/lib/utils.ts`

## Special Directories

**`.planning/`:**
- Purpose: GSD planning and codebase analysis documents
- Generated: Yes (by GSD agent commands)
- Committed: Yes

**`.claude/`:**
- Purpose: Claude agent skill definitions
- Generated: No
- Committed: Yes

**`.next/`:**
- Purpose: Next.js build output and cache
- Generated: Yes
- Committed: No (`.gitignore`)

**`node_modules/`:**
- Purpose: npm dependencies
- Generated: Yes
- Committed: No

---

*Structure analysis: 2026-05-13*
