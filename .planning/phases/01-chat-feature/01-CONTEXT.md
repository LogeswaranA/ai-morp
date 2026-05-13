# Phase 01: Chat Feature — Context

**Date:** 2026-05-13  
**Goal:** Add a `/chat` page where users ask natural language questions about their codebase and get AI-powered answers with Gortex graph context injected.

---

## Decisions

### Backend
- **Next.js API route** at `src/app/api/ask/route.ts` (no changes to external Gortex Go daemon)
- Streams response via `ReadableStream` / SSE so the UI can show tokens as they arrive
- API key stored as `ANTHROPIC_API_KEY` in `.env.local`

### LLM
- **Claude claude-sonnet-4-6** via `@anthropic-ai/sdk`
- System prompt explains Gortex context structure and instructs Claude to answer codebase questions
- Streaming enabled (`stream: true`)

### Context assembly (per question)
- Run `api.searchSymbols(question, 5)` to find the most relevant symbols
- Fetch source for the top symbol via `api.getSymbolSource(id)`
- Fetch `/v1/dashboard` stats snapshot (repo count, node count, caveats)
- Inject all of the above into the system prompt as structured context blocks
- Falls back gracefully if any context fetch fails

### UI/UX
- **New `/chat` page** following the exact existing page pattern:
  - `src/app/chat/page.tsx` — thin route shell (no `'use client'`)
  - `src/components/pages/ChatView.tsx` — full page component with `'use client'`
  - Added to `src/components/chrome/nav.ts` NAV array (icon: `chat`, kbd: `G A`)
- Message thread: user bubbles right, assistant bubbles left, streaming token append
- Input bar pinned to bottom of the page (textarea + send button)
- Streaming: fetch with `ReadableStream` reader, appending chunks to the last message
- No persistence (session-only history, cleared on page navigation)

---

## Canonical Refs

- `src/lib/hooks.ts` — useAsync pattern; new `useChat` does NOT use useAsync (streaming is imperative, not declarative fetch)
- `src/lib/api.ts` — `serverFetch`, `callToolJSON` patterns
- `src/components/chrome/nav.ts` — NAV array to extend
- `src/components/pages/SearchView.tsx` — closest analog page pattern
- `src/app/layout.tsx` — AppShell wraps all pages; chat page gets it for free
- `.env.local` — ANTHROPIC_API_KEY goes here

---

## Code Context (reusable assets)

- `useAsync` internal hook pattern — NOT used for chat (streaming requires imperative control)
- Existing `src/components/ui/input.tsx` and `src/components/ui/button.tsx` for the input bar
- `src/components/ui/scroll-area.tsx` for the message thread
- CSS custom properties (`var(--bg-2)`, `var(--fg-0)`, `var(--line-1)`, etc.) for theming
- `src/components/primitives/Icon.tsx` for the send icon

---

## Deferred

- Persistent chat history (requires a storage backend)
- Conversation memory across sessions
- Ability to pin/share a conversation
- `/v1/ask` on the Gortex daemon (would unify auth; future work)
