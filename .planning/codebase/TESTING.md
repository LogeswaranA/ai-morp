# Testing Patterns

**Analysis Date:** 2026-05-13

## Test Framework

**Runner:** None detected.

No test runner is configured in this repository. There is no `jest.config.*`, `vitest.config.*`, `playwright.config.*`, or `cypress.config.*` file present. The `package.json` devDependencies contain no testing packages (`jest`, `vitest`, `@testing-library/*`, `playwright`, `cypress`, etc.).

**Run Commands:**
```bash
npm run lint       # ESLint via next lint
npm run typecheck  # tsc --noEmit (type safety check only)
npm run build      # next build (compile-time validation)
```

There is no `test` script in `package.json`.

## Test File Organization

**Location:** No test files found in the repository.

A search for `*.test.*` and `*.spec.*` files under `src/` returns zero results. There is no `__tests__/` directory, no `tests/` directory, and no `e2e/` or `cypress/` directory.

## Test Coverage

**State:** Zero — no test infrastructure exists.

**Current validation mechanisms available:**
- TypeScript strict mode (`"strict": true` in `tsconfig.json`) catches type errors at compile time
- `next lint` enforces ESLint rules including `react-hooks/exhaustive-deps`
- `next build` performs full compile + tree-shake validation (catches missing imports, broken `@/` aliases)
- Manual verification against the live Gortex server at `http://localhost:4747`

## What Should Be Tested (Gap Analysis)

The following areas have zero automated test coverage and are the highest-priority gaps:

**`src/lib/utils.ts`** — Pure functions, easiest to test:
- `isTestSymbol(id)` — path matching heuristics for test file detection
- `isVendoredSymbol(id)` — path matching heuristics for vendor detection
- `scopeOf(id)` — classification logic combining the above two
- `pathOf(id)` — internal path extractor (private but testable via the above)
- Risk: silently wrong classification affects caveat scope filtering on the Dashboard

**`src/lib/flow.ts`** — Pure parsing logic:
- `parseStepId(id)` — parses `builtin::`, `stdlib::`, `dep::`, `external::`, `unresolved::`, and first-party ID formats
- `crossLabel(s)` — label formatting for repo-hop arrows
- Risk: edge-case ID formats from the Go server could silently produce wrong results in the Investigations and Processes views

**`src/lib/api.ts`** — HTTP + JSON parsing:
- `clipByBraces(lines)` — brace-balancing heuristic for source code display
- `callTool` / `callToolJSON` — JSON parsing fallbacks and error surface
- Risk: brace-matching bugs produce truncated source code in the SymbolInspector

**`src/lib/hooks.ts`** — Async state machine:
- `useAsync` — stale-tick cancellation (`tick.current` guard), loading/error transitions, `refetch` behavior
- `useRecentSearches` — localStorage read/write, deduplication, RECENT_MAX capping
- Risk: concurrency bugs in `useAsync` could surface as stale data shown after navigation

**`src/components/pages/` views** — Integration:
- Filter logic in `ContractsView`, `CaveatsView`, `ProcessesView` (useMemo-derived filtered lists)
- Scope filtering in `Dashboard` (`scopedCaveats`, `cavCounts`)

## Recommended Testing Setup (if adding tests)

**Suggested stack** for this Next.js 16 / React 19 / TypeScript 6 project:

```bash
npm install -D vitest @vitest/ui jsdom @testing-library/react @testing-library/user-event
```

**Vitest config to add** at repo root (`vitest.config.ts`):
```typescript
import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
  },
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
})
```

**Recommended test file placement:** Co-locate with source — `src/lib/utils.test.ts`, `src/lib/flow.test.ts`. This matches the project's flat `src/lib/` structure.

**Test script to add** to `package.json`:
```json
"test": "vitest",
"test:ui": "vitest --ui",
"test:coverage": "vitest run --coverage"
```

## Mocking Approach (Recommended)

**API layer:** Mock `src/lib/api.ts` at the module level in component tests. The `api` object is a singleton module export — replace with `vi.mock('@/lib/api')` and provide typed mock implementations.

**Zustand stores:** Reset between tests using `useStore.setState(initialState)` directly — Zustand exposes `setState` for testing without provider wrappers.

**`useAsync` / hooks:** Test via React Testing Library's `renderHook`. Provide a mock fetcher — no server needed.

**LocalStorage:** Use `vi.stubGlobal('localStorage', ...)` or `jsdom`'s built-in localStorage implementation.

## CI Configuration

**Current CI** (`.github/workflows/`): No workflow file runs tests. Dependabot is configured for npm and GitHub Actions version bumps (from git history). No test step in any workflow.

If tests are added, the recommended CI step is:
```yaml
- run: npm ci
- run: npm run typecheck
- run: npm test -- --run
- run: npm run build
```

---

*Testing analysis: 2026-05-13*
