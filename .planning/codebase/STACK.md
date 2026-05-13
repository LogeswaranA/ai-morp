# Technology Stack

**Analysis Date:** 2026-05-13

## Languages

**Primary:**
- TypeScript 6.0.3 - All source files under `src/` (strict mode, `noEmit: true`)

**Secondary:**
- CSS - Global styles in `src/app/globals.css` (Tailwind v4 utility layer + custom design tokens)
- JavaScript - Config files (`postcss.config.mjs`, `next.config.ts`)

## Runtime

**Environment:**
- Node.js 23.11.0 (current dev environment; no `.nvmrc` or `.node-version` pinfile — version not locked)

**Package Manager:**
- npm (lockfileVersion 3)
- Lockfile: `package-lock.json` present and committed

## Frameworks

**Core:**
- Next.js 16.2.4 - App Router (`src/app/`), RSC enabled (`rsc: true` in `components.json`), TypeScript config (`next.config.ts`)
- React 19.2.5 - UI rendering; uses `'use client'` directive where needed
- React DOM 19.2.5 - DOM bindings

**3D Rendering:**
- Three.js 0.184.0 - 3D scene primitives; used in `src/components/graph/views/`
- @react-three/fiber 9.6.0 - React renderer for Three.js
- @react-three/drei 10.7.7 - Three.js helpers (OrbitControls, etc.)

**Graph / Data Visualization:**
- graphology 0.26.0 - Graph data structure and algorithms
- graphology-layout-forceatlas2 0.10.1 - Force-directed layout for graph views
- recharts 3.8.1 - SVG chart components (used for data dashboards)
- mermaid 11.14.0 - Diagram rendering from text

**UI Component System:**
- shadcn 4.4.0 - Component scaffolding (style: `base-nova`, icon library: `lucide`)
- @base-ui/react 1.4.1 - Headless UI primitives underpinning shadcn components
- lucide-react 1.11.0 - Icon set
- Components config: `components.json`
- Component source: `src/components/ui/` (badge, button, card, input, scroll-area, separator, sheet, table, tabs, tooltip)

**Styling:**
- Tailwind CSS 4.2.4 - Utility-first CSS; imported directly via `@import "tailwindcss"` in globals.css
- @tailwindcss/postcss 4.x - PostCSS integration (`postcss.config.mjs`)
- tw-animate-css 1.4.0 - Animation utilities
- tailwind-merge 3.5.0 - Conditional class merging helper
- clsx 2.1.1 - Conditional className construction
- class-variance-authority 0.7.1 - Typed component variant definitions

**State Management:**
- zustand 5.0.12 - Lightweight client-side state store

**Syntax Highlighting:**
- shiki 4.0.2 - Code syntax highlighting (used for symbol source rendering)

**Build/Dev:**
- Next.js CLI - `next dev` / `next build` / `next start` / `next lint`
- TypeScript compiler - `tsc --noEmit` (typecheck script)

## Key Dependencies

**Critical:**
- `next` 16.2.4 - Framework; non-standard version — read `node_modules/next/dist/docs/` before modifying routing or data fetching
- `react` / `react-dom` 19.2.5 - Concurrent features; no legacy lifecycle patterns
- `three` + `@react-three/fiber` - Required for all 3D graph views (`Galaxies.tsx`, `City.tsx`, `Strata.tsx`, `Constellation.tsx`)
- `graphology` + `graphology-layout-forceatlas2` - Core graph layout engine for force-directed views

**Infrastructure:**
- `zustand` 5.0.12 - App-wide client state (pins, inspector state, etc. in `src/lib/`)
- `shiki` 4.0.2 - Powers source code display in the Investigations page
- `mermaid` 11.14.0 - Diagram rendering capability

## Configuration

**Environment:**
- `.env.local` - Not committed; template provided in `.env.local.example`
- `NEXT_PUBLIC_GORTEX_URL` - Base URL of gortex server (default: `http://localhost:4747`)
- `NEXT_PUBLIC_GORTEX_TOKEN` - Optional bearer token for authenticated server deployments

**Build:**
- `tsconfig.json` - TypeScript strict mode, `moduleResolution: bundler`, path alias `@/*` → `./src/*`
- `next.config.ts` - Minimal (no custom options set)
- `postcss.config.mjs` - Single plugin: `@tailwindcss/postcss`
- `components.json` - shadcn configuration (style, aliases, CSS variables)

## Platform Requirements

**Development:**
- Node.js (version not pinned; 23.11.0 verified working)
- npm for dependency management
- Gortex daemon running at `http://localhost:4747` (required for all data — the frontend has no mock fallback)

**Production:**
- Node.js server (Next.js `next start`)
- Gortex server accessible at the URL configured by `NEXT_PUBLIC_GORTEX_URL`

---

*Stack analysis: 2026-05-13*
