import Anthropic from '@anthropic-ai/sdk'

const GORTEX_URL =
  process.env.NEXT_PUBLIC_GORTEX_URL ||
  process.env.NEXT_PUBLIC_GORTEX_WEB_URL ||
  'http://localhost:4747'
const GORTEX_TOKEN = process.env.NEXT_PUBLIC_GORTEX_TOKEN || ''
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// ─── Gortex proxy ────────────────────────────────────────────────────────────

function gortexHeaders(): HeadersInit {
  const h: HeadersInit = { 'Content-Type': 'application/json' }
  if (GORTEX_TOKEN) h['Authorization'] = `Bearer ${GORTEX_TOKEN}`
  return h
}

// Tools routed to GET /v1/<path>
const REST_GET: Record<string, string> = {
  dashboard:        '/v1/dashboard',
  get_communities:  '/v1/communities',
  get_caveats:      '/v1/caveats',
  get_processes:    '/v1/processes',
}

// Tools routed to POST /v1/tools/<name>
const MCP_TOOLS = new Set([
  'search_symbols', 'get_symbol_source', 'smart_context',
  'get_callers', 'get_call_chain',
  'find_usages', 'get_dependencies', 'get_dependents',
  'get_repo_outline', 'get_file_summary',
  'analyze', 'flow_between',
])

function truncate(value: unknown, max = 6000): string {
  const s = typeof value === 'string' ? value : JSON.stringify(value)
  if (s.length <= max) return s
  return s.slice(0, max) + `\n\n[... ${s.length - max} chars truncated]`
}

async function callGortexTool(
  name: string,
  input: Record<string, unknown>,
): Promise<string> {
  try {
    // REST endpoint
    if (name in REST_GET) {
      const res = await fetch(`${GORTEX_URL}${REST_GET[name]}`, {
        headers: gortexHeaders(),
      })
      if (!res.ok) return `Error: HTTP ${res.status}`
      return truncate(await res.json())
    }

    // MCP tool proxy
    if (MCP_TOOLS.has(name)) {
      const res = await fetch(`${GORTEX_URL}/v1/tools/${name}`, {
        method: 'POST',
        headers: gortexHeaders(),
        body: JSON.stringify({ arguments: { ...input, format: 'json' } }),
      })
      if (!res.ok) return `Error: HTTP ${res.status}`
      const data = await res.json() as { content?: { text: string }[]; isError?: boolean }
      if (data.isError) return `Error: ${data.content?.[0]?.text ?? 'tool error'}`
      const text = data.content?.map(c => c.text).join('\n') ?? ''
      try { return truncate(JSON.parse(text)) } catch { return truncate(text) }
    }

    return `Error: unknown tool "${name}"`
  } catch (err) {
    return `Error: ${err instanceof Error ? err.message : String(err)}`
  }
}

// ─── Tool definitions ─────────────────────────────────────────────────────────

// The last tool gets cache_control so the full static header (system + tools)
// is cached together — saves ~3K tokens of input on every round-trip.
type Tool = Anthropic.Tool & { cache_control?: { type: 'ephemeral' } }

const TOOLS: Tool[] = [
  {
    name: 'smart_context',
    description:
      'Best first call for any exploration or open-ended question. ' +
      'Pass a task description; Gortex ranks and returns the most relevant symbols and snippets ' +
      'already trimmed to fit a token budget. Start here before drilling into specifics.',
    input_schema: {
      type: 'object' as const,
      properties: {
        task: { type: 'string', description: 'What you are trying to understand or accomplish' },
        repo: { type: 'string', description: 'Repo ID to restrict context to (optional)' },
        limit: { type: 'number', description: 'Max results (default 20)' },
      },
      required: ['task'],
    },
  },
  {
    name: 'search_symbols',
    description:
      'Search for symbols (functions, types, methods, interfaces, classes) in the indexed codebase. ' +
      'Returns IDs, names, kinds, file paths, and line numbers. Always search before claiming something doesn\'t exist.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Search query — name, concept, or description' },
        limit: { type: 'number', description: 'Max results (default 10, max 30)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_symbol_source',
    description:
      'Read the source code of a symbol by its ID. Use after search_symbols to inspect an implementation. ' +
      'Pass context_lines: 0 to return only the function/method body without surrounding file context — ' +
      'prefer this to avoid pulling in unrelated code. Only omit context_lines for large methods that need more.',
    input_schema: {
      type: 'object' as const,
      properties: {
        id: { type: 'string', description: 'Symbol ID from search_symbols or smart_context' },
        context_lines: {
          type: 'number',
          description: 'Extra lines of context around the symbol. Use 0 (default) to return the body only.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_file_summary',
    description:
      'Get a structural overview of a file — all top-level declarations without full source bodies. ' +
      'Use before get_symbol_source to understand what a file contains and decide which symbol to read.',
    input_schema: {
      type: 'object' as const,
      properties: {
        path: { type: 'string', description: 'File path (relative or absolute)' },
      },
      required: ['path'],
    },
  },
  {
    name: 'get_callers',
    description:
      'Get all symbols that call a given symbol — who uses this function or method. ' +
      'Returns a subgraph of caller nodes and edges.',
    input_schema: {
      type: 'object' as const,
      properties: {
        id: { type: 'string', description: 'Symbol ID' },
        depth: { type: 'number', description: 'Traversal depth (default 2)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_call_chain',
    description:
      'Get everything a symbol calls downstream (its callees). ' +
      'Use to trace a call flow from an entry point.',
    input_schema: {
      type: 'object' as const,
      properties: {
        id: { type: 'string', description: 'Symbol ID' },
        depth: { type: 'number', description: 'Traversal depth (default 3)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'flow_between',
    description:
      'Find ranked dataflow paths between two symbols — how data flows from source to sink. ' +
      'Use for "how does X reach Y?" and security/data-flow questions.',
    input_schema: {
      type: 'object' as const,
      properties: {
        source_id: { type: 'string', description: 'Symbol ID of the data source' },
        sink_id: { type: 'string', description: 'Symbol ID of the data sink' },
        max_depth: { type: 'number', description: 'Max traversal depth (default 8)' },
      },
      required: ['source_id', 'sink_id'],
    },
  },
  {
    name: 'find_usages',
    description: 'Find every place a symbol is referenced across the codebase.',
    input_schema: {
      type: 'object' as const,
      properties: {
        id: { type: 'string', description: 'Symbol ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_dependencies',
    description: 'Get what a symbol depends on — outgoing edges (imports, calls, type references).',
    input_schema: {
      type: 'object' as const,
      properties: {
        id: { type: 'string', description: 'Symbol ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_repo_outline',
    description:
      'Get a structural outline of an indexed repo — directories, files, and top-level symbols. ' +
      'Use to understand repo layout before drilling in.',
    input_schema: {
      type: 'object' as const,
      properties: {
        repo: { type: 'string', description: 'Repo ID (leave empty for all repos)' },
      },
    },
  },
  {
    name: 'analyze',
    description:
      'Run a structural or quality analysis over the codebase. ' +
      'hotspots=most-called functions, dead_code=unreachable symbols, cycles=circular deps, ' +
      'todos=TODO comments, routes=HTTP/API endpoints, models=ORM/DB models, components=UI component tree, ' +
      'error_surface=error handling patterns, external_calls=calls to outside services, ' +
      'goroutine_spawns=concurrent code, event_emitters=event-driven patterns.',
    input_schema: {
      type: 'object' as const,
      properties: {
        kind: {
          type: 'string',
          enum: [
            'hotspots', 'dead_code', 'cycles', 'todos',
            'routes', 'models', 'components',
            'error_surface', 'external_calls',
            'goroutine_spawns', 'event_emitters',
          ],
        },
        repo: { type: 'string', description: 'Repo ID to scope the analysis (optional)' },
      },
      required: ['kind'],
    },
  },
  {
    name: 'get_processes',
    description:
      'Get automatically discovered cross-repo flows: entry-point-to-completion call chains ' +
      'detected by Gortex. Shows top-level user journeys through the codebase.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'dashboard',
    description:
      'Get high-level codebase stats: number of repos, total nodes, edges, caveats, ' +
      'language breakdown, and caveat severity distribution.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'get_communities',
    description:
      'Get code communities — clusters of tightly interconnected symbols detected by graph analysis. ' +
      'Useful for understanding module and service boundaries.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'get_caveats',
    description:
      'Get code quality issues ranked by severity: security problems, performance hotspots, ' +
      'deprecated patterns, dead code, and boundary violations.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
    // Cache breakpoint — everything above (system + all tools) is cached as one unit.
    // Reads as a cache hit on every subsequent turn in the same conversation.
    cache_control: { type: 'ephemeral' },
  },
]

// ─── System prompt ────────────────────────────────────────────────────────────

function buildSystem(repo: string | null): string {
  const repoClause = repo
    ? `\n\nSCOPE: The user has restricted this conversation to the "${repo}" repository. ` +
      `All searches, analysis, and source reads must focus on this repo. ` +
      `When calling search_symbols add "repo:${repo}" to queries. ` +
      `When calling get_repo_outline set repo: "${repo}". ` +
      `When calling smart_context set repo: "${repo}". ` +
      `Do not discuss or reference symbols from other repositories unless explicitly asked.`
    : ''

  return (
    `You are a code intelligence assistant with live access to the user's codebase via Gortex, ` +
    `a graph-based code analysis platform.` +
    repoClause +
    `\n\nYou have tools to search symbols, read source code, trace call chains, find usages, ` +
    `run structural analyses, and explore repo layout. Use them actively — don't guess when you can look it up.\n\n` +
    `Strategy:\n` +
    `- Start with smart_context for open-ended or exploratory questions — it returns the most relevant snippets in one call\n` +
    `- Use search_symbols when looking for a specific named symbol\n` +
    `- Call get_symbol_source(id, context_lines: 0) to read a function body — context_lines: 0 returns only the body, not surrounding file\n` +
    `- Use get_file_summary to scan a file's declarations before deciding which symbol to read\n` +
    `- Use get_callers / get_call_chain to explain how things connect\n` +
    `- Use flow_between(source_id, sink_id) for data-flow and "how does X reach Y" questions\n` +
    `- Use analyze(hotspots) for "what's most important" questions\n` +
    `- Use analyze(dead_code) for cleanup questions\n` +
    `- Use analyze(routes) for API/endpoint questions\n` +
    `- Cite file paths and symbol names in your answers\n` +
    `- Be concise but complete — answer what was asked`
  )
}

// ─── SSE helpers ──────────────────────────────────────────────────────────────

const enc = new TextEncoder()

function sse(event: string, data: string): Uint8Array {
  return enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

// ─── Route handler ────────────────────────────────────────────────────────────

const MAX_ROUNDS = 12

export async function POST(request: Request): Promise<Response> {
  const body = await request.json() as {
    question: string
    history?: { role: 'user' | 'assistant'; content: string }[]
    repo?: string | null
  }
  const { question, history = [], repo = null } = body

  if (!question?.trim()) {
    return new Response('Missing question', { status: 400 })
  }

  // Build the message list Claude sees. History is plain text pairs.
  const messages: Anthropic.MessageParam[] = [
    ...history.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    })),
    { role: 'user', content: question },
  ]

  // System as array so we can attach cache_control.
  // The cache breakpoint on the last tool (above) + this breakpoint means
  // system + all tool definitions are cached together on every turn.
  const system: Anthropic.TextBlockParam[] = [
    {
      type: 'text',
      text: buildSystem(repo),
      cache_control: { type: 'ephemeral' },
    },
  ]

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: string, data: string) =>
        controller.enqueue(sse(event, data))

      try {
        for (let round = 0; round < MAX_ROUNDS; round++) {
          const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-6',
            max_tokens: 4096,
            system,
            tools: TOOLS as Anthropic.Tool[],
            tool_choice: { type: 'auto' },
            messages,
          })

          // Append Claude's response to the running message list
          messages.push({ role: 'assistant', content: response.content })

          if (response.stop_reason === 'end_turn' || response.stop_reason === 'max_tokens') {
            const text = response.content
              .filter((b): b is Anthropic.TextBlock => b.type === 'text')
              .map(b => b.text)
              .join('')

            const CHUNK = 24
            for (let i = 0; i < text.length; i += CHUNK) {
              emit('text', text.slice(i, i + CHUNK))
            }
            break
          }

          if (response.stop_reason === 'tool_use') {
            const toolBlocks = response.content.filter(
              (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
            )

            const results: Anthropic.ToolResultBlockParam[] = []

            for (const block of toolBlocks) {
              emit('tool', block.name)

              const result = await callGortexTool(
                block.name,
                block.input as Record<string, unknown>,
              )

              results.push({
                type: 'tool_result',
                tool_use_id: block.id,
                content: result,
              })
            }

            messages.push({ role: 'user', content: results })
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        emit('text', `\n\n[Error: ${msg}]`)
      } finally {
        emit('done', '')
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  })
}
