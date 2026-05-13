# Codebase Concerns

**Analysis Date:** 2026-05-13

---

## Tech Debt

**Contract `breaking` flag is a stub:**
- Issue: `Contract.breaking` in `src/lib/schema.ts` (line 127) is documented as "unused / false pending future work" in `src/components/pages/ContractsView.tsx` (line 71). The `breakingTotal` counter is sourced from `ContractValidation.summary.breaking` (the separate validation endpoint), not from the per-contract `breaking` field. The two sources can silently disagree.
- Files: `src/lib/schema.ts`, `src/components/pages/ContractsView.tsx`
- Impact: Contract rows can appear safe when breaking changes exist, or the badge can mismatch the validation summary.
- Fix approach: Either populate `Contract.breaking` server-side from validation results, or remove the field from the schema and rely solely on `ContractValidation`.

**`graphStyle` type includes unimplemented values:**
- Issue: `src/lib/tweaks.ts` (line 17) declares `graphStyle: 'constellation' | 'tree' | 'sankey' | '3d'`. The values `tree` and `sankey` have no renderer — no component reads or switches on these values. They are dead options silently persisted to `localStorage`.
- Files: `src/lib/tweaks.ts`
- Impact: If a user were to set `graphStyle` to `tree` or `sankey` via direct `localStorage` manipulation nothing renders; the type also misleads future developers into thinking implementations exist.
- Fix approach: Remove `tree` and `sankey` from the union until implementations exist, or add guarded stubs that surface a "coming soon" empty state.

**`mermaid` dependency imported but never used:**
- Issue: `mermaid` (version `^11.14.0`) is listed in `package.json` dependencies but has zero import references across all source files under `src/`.
- Files: `package.json`
- Impact: Dead weight — roughly 2–3 MB in the client bundle if tree-shaking fails to eliminate it.
- Fix approach: Remove from `dependencies` until a Mermaid-rendering component is actually introduced.

**`DashboardSnapshot` type is duplicated:**
- Issue: `DashboardSnapshot` is defined in both `src/lib/schema.ts` (lines 195–209, the correct UI-shaped version) and `src/lib/types.ts` (lines 140–150, a narrower legacy version). The two definitions differ: `schema.ts` includes `kinds`, `languages`, `repos`, `activity`, `caveats`, `processes`; `types.ts` has none of those.
- Files: `src/lib/schema.ts`, `src/lib/types.ts`
- Impact: Importing from the wrong file silently type-narrows the snapshot and hides fields at compile time.
- Fix approach: Delete `DashboardSnapshot` from `src/lib/types.ts` and ensure all imports use `src/lib/schema.ts`.

**`Process` type is also duplicated:**
- Issue: `Process` is defined in both `src/lib/schema.ts` (UI-shaped, lines 22–34) and `src/lib/types.ts` (lines 88–98, raw MCP shape). Fields differ significantly (`entry` vs `entry_point`, `crosses` vs no crosses, `risk` vs no risk, etc.).
- Files: `src/lib/schema.ts`, `src/lib/types.ts`
- Impact: Consuming `types.Process` where `schema.Process` is expected will compile without error if both are in scope because TypeScript structural typing will partially overlap. Runtime failures are silent.
- Fix approach: Rename the raw-MCP variant in `types.ts` to `RawProcess` or remove it if nothing in the frontend consumes it directly.

---

## Known Bugs

**FA2 layout uses non-deterministic `Math.random()` for initial seed positions:**
- Symptoms: Constellation graph view (`src/components/graph/views/Constellation.tsx`, line 94) uses `Math.random()` for initial FA2 seed positions. Every page reload or filter change produces a different layout, disorienting users who re-open the same view.
- Files: `src/components/graph/views/Constellation.tsx`
- Trigger: Opening the graph page or toggling a repo/kind filter always reshuffles node positions.
- Workaround: None currently; user must mentally re-orient on every filter change.

**SSE `subscribeEvents` is defined but never subscribed to anywhere in the UI:**
- Symptoms: `api.subscribeEvents` in `src/lib/api.ts` (line 280) creates an `EventSource` for live graph-change events. No component calls it. The comment in `src/lib/hooks.ts` (line 20) mentions "reconnect / SSE invalidation" but no hook invokes `subscribeEvents`.
- Files: `src/lib/api.ts`, `src/lib/hooks.ts`
- Trigger: The live-update indicator in `StatusBar` only reflects the most recent dashboard poll, not a real-time event stream. File changes on the server are not pushed to the client.
- Workaround: Users must click "Refresh" buttons manually.

---

## Security Considerations

**Bearer token exposed in SSE URL query string:**
- Risk: `src/lib/api.ts` (line 281) appends the auth token as `?token=<value>` in the EventSource URL. Query parameters appear in server access logs, browser history, and Referer headers.
- Files: `src/lib/api.ts`
- Current mitigation: Token is only needed when the server runs with `--auth-token`; default localhost setup is unauthenticated.
- Recommendations: Pass the token in the `Authorization` header. Native `EventSource` does not support custom headers; use a `fetch`-based SSE polyfill (e.g. `@microsoft/fetch-event-source`) that does.

**`dangerouslySetInnerHTML` with Shiki-generated HTML:**
- Risk: `src/components/primitives/CodeBlock.tsx` (line 137) injects Shiki output via `dangerouslySetInnerHTML`. Shiki renders the code string passed to it; the code comes from `api.getSymbolSource` which fetches raw source text from the Gortex server.
- Files: `src/components/primitives/CodeBlock.tsx`, `src/lib/api.ts`
- Current mitigation: Shiki escapes all HTML before injecting, so code content itself is safe. The risk window is if Shiki's output is ever manipulated before injection (e.g. a man-in-the-middle on a non-HTTPS `localhost:4747`).
- Recommendations: Confirm `SERVER_URL` is HTTPS in production; add a Content Security Policy that disallows inline scripts if this app is ever deployed publicly.

**Auth token sourced from `NEXT_PUBLIC_*` variable:**
- Risk: `NEXT_PUBLIC_GORTEX_TOKEN` in `src/lib/api.ts` (line 17) is a Next.js public env var, meaning its value is embedded in the client-side JavaScript bundle and visible to anyone who downloads the JS.
- Files: `src/lib/api.ts`
- Current mitigation: `NEXT_PUBLIC_GORTEX_TOKEN` is undocumented as required; the `.env.local.example` marks it optional for localhost.
- Recommendations: If deployed behind auth, proxy all `/v1/*` requests through a Next.js API route that holds the token server-side, rather than shipping it to the browser.

---

## Performance Bottlenecks

**ForceAtlas2 runs synchronously on the main thread:**
- Problem: `src/components/graph/views/Constellation.tsx` (lines 104–117) runs `forceatlas2.assign(g, { iterations: 450 })` synchronously inside a `useMemo`. For graphs with 1,600 nodes and 3,000 edges (the `MAX_NODES`/`MAX_EDGES` caps), this blocks the main thread for hundreds of milliseconds, freezing the UI.
- Files: `src/components/graph/views/Constellation.tsx`
- Cause: `graphology-layout-forceatlas2` has no Web Worker mode in the version used; the synchronous call is inside React rendering.
- Improvement path: Move FA2 to a Web Worker via `graphology-layout-forceatlas2/worker`, or reduce `FA2_ITERATIONS` and add `barnesHutOptimize: true` for all sizes (currently only enabled above 400 nodes).

**`useDashboard` is called by three separate components simultaneously:**
- Problem: `Dashboard.tsx`, `SideRail.tsx`, and `StatusBar.tsx` each independently call `useDashboard()` which fires `GET /v1/dashboard`. On initial load, three parallel identical requests hit the server.
- Files: `src/components/dashboard/Dashboard.tsx`, `src/components/chrome/SideRail.tsx`, `src/components/chrome/StatusBar.tsx`
- Cause: No shared cache or React Query / SWR — each `useAsync` call is independent.
- Improvement path: Lift dashboard data into a Zustand store or add a global SWR/React Query cache so the three consumers share one request.

**`normalizeCssColor` leaks a DOM node into `document.body`:**
- Problem: `src/components/graph/views/three-common.tsx` (lines 22–38) appends a `<span>` to `document.body` on first call and never removes it. While harmless at one node, the pattern is fragile and will cause test failures in SSR/JSDOM environments where `document.body` may not exist.
- Files: `src/components/graph/views/three-common.tsx`
- Improvement path: Use `document.createElement('canvas')` + a 2D context for color parsing, or store the probe span in a module-scoped WeakRef and guard with `if (typeof document !== 'undefined')`.

**Each graph 3D view (`Strata`, `Galaxies`, `City`) re-computes full degree maps independently:**
- Problem: Switching between the three 3D sub-views in `Graph3D.tsx` mounts/unmounts each view component. Each one runs `computeDegree(graph.nodes, graph.edges)` from scratch in `useMemo`. For large graphs this is `O(E)` per switch.
- Files: `src/components/graph/views/Strata.tsx`, `src/components/graph/views/Galaxies.tsx`, `src/components/graph/views/City.tsx`
- Improvement path: Compute `degree` once in `Graph3D.tsx` and pass it down as a prop.

---

## Fragile Areas

**`useAsync` swallows `loading: false` when requests race:**
- Files: `src/lib/hooks.ts` (lines 26–53)
- Why fragile: The `tick` ref correctly drops stale responses, but the `finally` block (line 42) checks `if (t !== tick.current) return`. If a refetch fires while the previous fetch is still in the `.then` callback, the `finally` from the first fetch never runs `setLoading(false)`, leaving the component stuck in loading state until the second request resolves or rejects.
- Safe modification: Move `setLoading(false)` into both `.then` and `.catch` arms rather than relying on `.finally`.
- Test coverage: None — there are no tests for `useAsync`.

**`callToolJSON` silently swallows JSON parse failures:**
- Files: `src/lib/api.ts` (lines 51–58)
- Why fragile: On parse failure it returns `{ nodes: [], edges: [], text } as unknown as T`. The `as unknown as T` cast means callers receive a structurally wrong object that matches the expected type at compile time but has unexpected extra fields (`text`) and missing required ones. Downstream code that accesses `result.processes` or `result.communities` will silently get `undefined`.
- Safe modification: Throw on parse failure and let `useAsync` surface it as an error state, or narrow the return type to `T | { error: string }`.

**`snap = data!` non-null assertion in Dashboard:**
- Files: `src/components/dashboard/Dashboard.tsx` (line 359)
- Why fragile: The `data!` assertion fires after the early-return guards for `loading && !data` and `error && !data`. A server response that sets `loading = false, error = null, data = null` (theoretically unreachable but possible if `serverFetch` resolves with a 204 No Content) would pass both guards and then crash on `snap.stats.total_nodes`.
- Safe modification: Replace `data!` with a null-check that renders an empty/fallback state.

**`Graph3D.tsx` reads/writes `localStorage` directly outside a hook:**
- Files: `src/components/graph/views/Graph3D.tsx` (lines 30–36)
- Why fragile: Two separate `useEffect` calls — one reads on mount, one writes on every `sub` change. This pattern causes a hydration mismatch on initial SSR render (the default `'galaxies'` renders server-side; the stored value may differ). The codebase already wraps similar persistent state in Zustand's `persist` middleware (`useTweaks`, `usePins`); this is an inconsistency.
- Safe modification: Move 3D mode preference into `useTweaks` so it is persisted via the same Zustand path and survives SSR cleanly.

**`SymbolInspector` hardcodes `callers: 0, callees: 0` throughout:**
- Files: `src/components/chrome/SymbolInspector.tsx` (lines 79, 143, etc.), `src/components/graph/views/Galaxies.tsx` (line 143), `src/components/graph/views/Strata.tsx` (line 147), `src/components/graph/views/City.tsx` (line 158), `src/components/pages/SearchView.tsx` (line 116), `src/components/pages/CaveatsView.tsx` (line 116)
- Why fragile: Every `setSym` call across the codebase passes `callers: 0, callees: 0, community: ''`. These fields exist on `InspectorSym` but are never populated from real data. If the inspector ever starts rendering these values they will silently show "0" for everything.
- Safe modification: Either remove the stale fields from `InspectorSym` in `src/lib/inspector.ts`, or populate them from `useUsages` / `useDependencies` results.

---

## Scaling Limits

**Graph node/edge hard caps hide data silently:**
- Current capacity: Constellation shows max 1,600 nodes / 3,000 edges. Galaxies: 80 nodes per repo. Strata: 60 nodes per plane / 400 cross edges. City: 30 buildings per repo / 80 skybridges.
- Limit: Beyond these caps, the UI silently drops lower-degree nodes with no indication that the view is truncated.
- Scaling path: Add a visible truncation banner (e.g. "Showing top 1,600 of 12,000 nodes"). Consider progressive loading or level-of-detail thinning as camera zoom changes.

**InvestigationView process selector truncates at 20 items:**
- Current capacity: The `<select>` dropdown in `src/components/pages/InvestigationView.tsx` (line 136) uses `filtered.slice(0, 20)`.
- Limit: Repos with more than 20 processes in a category silently hide the rest.
- Scaling path: Replace with a searchable select or virtualised list.

**Step list in both ProcessesView and InvestigationView caps at 200:**
- Current capacity: `STEP_LIMIT = 200` in both `src/components/pages/ProcessesView.tsx` (line 17) and `src/components/pages/InvestigationView.tsx` (line 25).
- Limit: The comment acknowledges SQLite-style flows with 800+ steps. Steps beyond 200 are invisible with only a count shown.
- Scaling path: Implement virtualised list rendering (e.g. `react-virtual`) so all steps are accessible without DOM inflation.

---

## Missing Critical Features

**No polling or SSE-driven data refresh:**
- Problem: `api.subscribeEvents` exists in `src/lib/api.ts` but is not consumed anywhere. All pages show stale data until the user manually clicks "Refresh". The `refetch` function in `useAsync` is called only from explicit button clicks.
- Blocks: Real-time graph change visibility; the "live · watch" StatusBar label is misleading (it reflects the last successful dashboard fetch, not an actual live connection).

**No investigation persistence:**
- Problem: Selected process and step index in `src/components/pages/InvestigationView.tsx` are local `useState` — they reset on navigation or page refresh. AGENTS.md explicitly notes "There is no persistence yet".
- Blocks: Named/saved investigations; hypothesis pinning; sharing a specific flow view via URL.

**Caveats layer filter in GraphView is not wired:**
- Problem: `src/components/graph/GraphView.tsx` (lines 88–96) renders a "Caveats layer" filter panel with checkboxes (`deprecated`, `risk`, `hot`, `unowned`, `cycle`, `boundary`) using `defaultChecked` only. These checkboxes have no `onChange` handler and no state — they cannot filter anything.
- Files: `src/components/graph/GraphView.tsx`
- Impact: Users see a filter UI that does nothing. Selecting/deselecting caveats has no effect on the graph canvas.

**`tree` and `sankey` graph view modes are in the type system but have no implementation:**
- Problem: `useTweaks` allows `graphStyle: 'tree' | 'sankey'` but neither `GraphView.tsx` nor any child renders a tree or Sankey component.
- Files: `src/lib/tweaks.ts`, `src/components/graph/GraphView.tsx`
- Blocks: The Sankey view mentioned in AGENTS.md as removed pending a timeline endpoint.

**Services page has no drill-in functionality:**
- Problem: `src/components/pages/ServicesView.tsx` header says "click to drill in" but repo cards have no `onClick` handler and no link. Clicking a repo card does nothing.
- Files: `src/components/pages/ServicesView.tsx`
- Impact: Users are invited to click but nothing happens.

---

## Test Coverage Gaps

**Zero tests across the entire frontend:**
- What's not tested: All hooks (`src/lib/hooks.ts`), all API layer functions (`src/lib/api.ts`), all utility functions (`src/lib/utils.ts`, `src/lib/flow.ts`), and all React components.
- Files: Entire `src/` tree
- Risk: Refactors to `useAsync`, `callToolJSON`, `parseStepId`, or `scopeOf` can silently break data flows. The race-condition risk in `useAsync` (see Fragile Areas) is unverifiable without tests.
- Priority: High — `src/lib/utils.ts` (`isTestSymbol`, `isVendoredSymbol`, `scopeOf`) and `src/lib/flow.ts` (`parseStepId`) are pure functions with no side effects and are ideal first targets.

**No test runner configured:**
- What's missing: `package.json` has no `test` script. No `jest.config.*`, `vitest.config.*`, or equivalent file exists at the project root.
- Files: `package.json`
- Risk: There is no CI gate on correctness; any future test additions require framework setup first.
- Priority: High — add Vitest (compatible with Next.js/React 19 without ejecting) and at minimum cover the `src/lib/` utilities.

---

*Concerns audit: 2026-05-13*
