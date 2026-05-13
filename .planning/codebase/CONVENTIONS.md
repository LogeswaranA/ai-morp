# Coding Conventions

**Analysis Date:** 2026-05-13

## Naming Patterns

**Files:**
- React components: PascalCase `.tsx` — `Dashboard.tsx`, `AppShell.tsx`, `ContractsView.tsx`
- Utility/lib modules: camelCase `.ts` — `hooks.ts`, `utils.ts`, `tweaks.ts`, `cmdk.ts`
- Data-only modules (constants, nav): camelCase `.ts` — `nav.ts`, `path.ts`
- UI primitives from shadcn: lowercase with hyphens — `button.tsx`, `scroll-area.tsx`, `card.tsx`

**Functions:**
- React components: PascalCase — `Dashboard`, `AppShell`, `RepoCard`
- Private sub-components (file-scoped, not exported): PascalCase — `Kpi`, `GraphPulse`, `ActivityFeed`
- Hooks: `use` prefix + PascalCase — `useDashboard`, `useAsync`, `useTweaks`, `useRecentSearches`
- Utilities: camelCase — `cn`, `isTestSymbol`, `scopeOf`, `parseStepId`, `crossLabel`, `formatTimeAgo`
- API method names: camelCase — `dashboard`, `repos`, `processDetail`, `getSymbolSource`

**Variables / Constants:**
- Constant maps and lookup objects: SCREAMING_SNAKE_CASE — `KIND_COLORS`, `LANG_COLORS`, `RECENT_KEY`, `RECENT_MAX`, `TYPE_FILTERS`, `SCOPE_FILTERS`
- Local variables: camelCase — `caveatScope`, `typeCounts`, `issuesByContract`
- Zustand store state keys: camelCase — `panelOpen`, `setPanelOpen`

**Types:**
- `type` aliases: PascalCase — `Async<T>`, `Repo`, `Contract`, `NavItem`, `StepInfo`, `CodeScope`
- `interface` declarations: PascalCase — `GortexNode`, `GortexEdge`, `GraphStats`, `HealthResponse`
- Union string literal types: PascalCase alias — `Theme`, `Layout`, `Scope`, `Density`, `NodeKind`, `EdgeKind`
- Internal filter subtypes derived from schema types follow the pattern `XFilter = SchemaType | 'all'` — `ScopeFilter`, `TypeFilter`

## Code Style

**Formatting:**
- No Prettier config file detected — formatting enforced via Next.js's built-in ESLint rule set (`next lint`)
- Single quotes for strings throughout all `.ts` / `.tsx` files
- No semicolons at line ends in `src/lib/` and `src/components/` (exception: shadcn-generated `src/components/ui/` uses semicolons)
- 2-space indentation everywhere
- Trailing commas on multi-line arrays and objects

**Linting:**
- `next lint` (Next.js ESLint integration, no custom `.eslintrc` — defaults apply)
- TypeScript strict mode enabled (`"strict": true` in `tsconfig.json`)
- `eslint-disable-next-line react-hooks/exhaustive-deps` used sparingly when `useAsync` intentionally omits deps to avoid re-run loops (see `src/lib/hooks.ts:51`)
- `noEmit: true` — typecheck only; `tsc --noEmit` is a separate script

## Import Organization

**Order (observed across files):**
1. React and Next.js — `import { useState } from 'react'`, `import Link from 'next/link'`
2. Third-party packages — `import { create } from 'zustand'`
3. Internal `@/` alias imports — components first, then lib modules, then types
4. Relative imports — `import { NAV } from './nav'`

**Path Aliases:**
- `@/*` maps to `src/*` (configured in `tsconfig.json`)
- Common alias usage: `@/components/primitives/Icon`, `@/lib/hooks`, `@/lib/schema`, `@/lib/utils`
- shadcn components use `@/components/ui/*`
- No barrel `index.ts` files — all imports reference the exact file

## Component Patterns

**Client vs Server Components:**
- All interactive components are explicitly marked `'use client'` at the top of the file
- Route page files (`src/app/*/page.tsx`) are server components by default — they import and render a single named component from `src/components/`
- `src/app/layout.tsx` is a server component; it wraps everything in `<AppShell>` which is client-side

**Page Pattern (thin routes):**
Route pages are one-liners that delegate to a component:
```typescript
// src/app/contracts/page.tsx
import { ContractsView } from '@/components/pages/ContractsView'
export default function ContractsPage() {
  return <ContractsView />
}
```

**View Components (feature pages):**
Full page views live in `src/components/pages/` and follow this structure:
1. `'use client'` directive
2. Import hooks from `@/lib/hooks` (never `fetch` directly)
3. Local filter state with `useState`
4. `useMemo` for derived data
5. Loading / error branches before main render
6. Named export matching the filename — `ContractsView` from `ContractsView.tsx`

**Sub-components (file-local):**
Private helper components are defined in the same file as the feature they support, above the main export. They are not exported. Example: `Kpi`, `RepoCard`, `GraphPulse`, `ActivityFeed` inside `Dashboard.tsx`.

**Props Typing:**
Inline object types for simple props:
```typescript
function Icon({ name, size = 14, className }: { name: string; size?: number; className?: string })
```
Named `type` alias for reused or complex props:
```typescript
type RingProps = { segments: ...; size?: number; stroke?: number; innerLabel?: string; innerValue?: string }
```

**Shadcn / UI primitives:**
`src/components/ui/` contains shadcn-generated components using `cva` (class-variance-authority) with `@base-ui/react` as the headless primitive layer. These use semicolons and double quotes (shadcn generator defaults). Do not hand-edit these files — re-generate with `shadcn add`.

## State Management

**Global state:** Zustand stores, all in `src/lib/`:
- `tweaks.ts` — theme, layout, density, graph style (persisted to localStorage under `gortex:tweaks`)
- `inspector.ts` — currently selected symbol for the right-pane inspector
- `pins.ts` — pinned symbols list (persisted under `gortex:pins`)
- `cmdk.ts` — command palette open/close state

**Server state:** All server data flows through `useAsync` in `src/lib/hooks.ts`. Hooks return `{ data, loading, error, refetch }`. Components destructure these and handle all three states.

**localStorage keys:**
All localStorage keys are namespaced under `gortex:` — `gortex:tweaks`, `gortex:pins`, `gortex:recents`.

## Data Layer Rules (from AGENTS.md)

- **Pages must consume data through `lib/hooks.ts` only.** Do not call `fetch` directly from a component.
- **No mocked / seeded data.** Any mocked data is a bug. Wire to `/v1/*`.
- If a page needs data not exposed by an endpoint, add the endpoint in `internal/server/dashboard.go` — do not create a frontend fixture.

## Error Handling

**Async hooks:** Errors are caught in `useAsync` and stored in `error: string | null`. Components render an error state when `error && !data`.

**API layer:** `serverFetch` throws `Error(`Server API error ${res.status}: ${text}`)` on non-2xx responses. `callTool` throws when `data.isError` is true. Individual `api.*` methods catch and return `null` for optional lookups (e.g., `processDetail`, `getSymbol`).

**Render guards:** Components guard with `if (loading && !data)` and `if (error && !data)` before accessing `data`. After those guards, `data!` non-null assertion is safe.

## CSS / Styling

**Utility classes:** Tailwind v4 via `@import "tailwindcss"` in `src/app/globals.css`. Used mainly in shadcn `src/components/ui/` components.

**Custom CSS classes:** Feature components (`src/components/dashboard/`, `src/components/pages/`, etc.) use **custom BEM-inspired class names** defined in `src/app/globals.css` — `page-hd`, `card`, `card-hd`, `card-bd`, `kpi-row`, `kpi`, `btn`, `btn ghost`, `btn primary`, `hstack`, `vstack`, `mono`, `faint`, `nowrap`, `tbl`, `tag-dim`, `chip`, `seg`, `legend`.

**Design tokens:** All colors and spacing reference CSS custom properties — `var(--bg-0)`, `var(--fg-1)`, `var(--accent)`, `var(--k-function)`, etc. Three themes: `ink` (default dark), `paper` (light), `terminal` (phosphor). Applied via `data-theme` attribute on `<html>`.

**Inline styles:** Widely used for one-off layout adjustments (`style={{ display: 'grid', gap: 8 }}`). Not considered a convention violation here — this is the established pattern in this codebase for micro-layout inside components.

**`cn()` helper:** Used only in `src/components/ui/` shadcn components to merge Tailwind classes. Feature components use string concatenation for class composition (e.g., `` `nav-item ${active ? 'active' : ''}` ``).

## Logging

No logging framework. No `console.log` calls in the feature code. Parse errors in `api.ts` are silently swallowed with `catch { return [] }` or `catch { return null }` — this is intentional per API resilience pattern.

## Comments

**When to comment:**
- Module-level doc comment explaining what the file owns and its constraints (see `src/lib/schema.ts`, `src/lib/utils.ts`, `src/lib/flow.ts`)
- Inline comment before non-obvious logic or algorithmic steps (see `clipByBraces` in `src/lib/api.ts`)
- `// eslint-disable-next-line` with a brief reason when suppressing a lint rule

**Style:** Single-line `//` comments only. No JSDoc `/** */` blocks in feature code. No TSDoc annotations.

## Module Design

**Exports:**
- Named exports only — no default exports from lib modules. Default exports used only for Next.js route pages (`export default function DashboardPage`).
- Components are named exports matching their filename.
- `api` is exported as a single object literal from `src/lib/api.ts` — not individual functions.

**No barrel files:** Each file is imported by its exact path. There is no `src/components/index.ts` or `src/lib/index.ts`.

---

*Convention analysis: 2026-05-13*
