'use client'

import { useRef, useState } from 'react'
import { Icon } from '@/components/primitives/Icon'
import { useRepos } from '@/lib/hooks'
import type { Repo } from '@/lib/schema'

type Message = {
  role: 'user' | 'assistant'
  content: string
  tools?: string[]
  repoScope?: string | null  // repo id in scope when this message was sent
}

const TOOL_LABELS: Record<string, string> = {
  smart_context:     'gathering context',
  search_symbols:    'searching symbols',
  get_symbol_source: 'reading source',
  get_file_summary:  'scanning file',
  get_callers:       'tracing callers',
  get_call_chain:    'tracing calls',
  flow_between:      'tracing data flow',
  find_usages:       'finding usages',
  get_dependencies:  'resolving deps',
  get_repo_outline:  'reading structure',
  analyze:           'analyzing codebase',
  get_processes:     'loading processes',
  dashboard:         'fetching stats',
  get_communities:   'loading communities',
  get_caveats:       'checking caveats',
}

export function ChatView() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null)  // null = all repos
  const { data: repos } = useRepos()
  const threadRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const activeRepo: Repo | null =
    repos?.find(r => r.id === selectedRepo) ?? null

  function scrollToBottom() {
    const el = threadRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

  async function send() {
    const q = input.trim()
    if (!q || streaming) return

    const history = messages.map(m => ({ role: m.role, content: m.content }))
    const scopeAtSend = selectedRepo

    setMessages(prev => [
      ...prev,
      { role: 'user', content: q, repoScope: scopeAtSend },
      { role: 'assistant', content: '', tools: [], repoScope: scopeAtSend },
    ])
    setInput('')
    setStreaming(true)
    requestAnimationFrame(scrollToBottom)

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history, repo: scopeAtSend }),
      })

      if (!res.ok || !res.body) {
        const errText = await res.text()
        setMessages(prev => {
          const next = [...prev]
          next[next.length - 1] = {
            role: 'assistant',
            content: `Error: ${errText}`,
            repoScope: scopeAtSend,
          }
          return next
        })
        return
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const blocks = buffer.split('\n\n')
        buffer = blocks.pop() ?? ''

        for (const block of blocks) {
          let eventType = ''
          let rawData = ''
          for (const line of block.split('\n')) {
            if (line.startsWith('event: ')) eventType = line.slice(7).trim()
            else if (line.startsWith('data: ')) rawData = line.slice(6)
          }
          if (!eventType || !rawData) continue

          let data: string
          try { data = JSON.parse(rawData) as string } catch { continue }

          if (eventType === 'tool') {
            setMessages(prev => {
              const next = [...prev]
              const last = next[next.length - 1]
              if (last?.role === 'assistant') {
                const tools = last.tools ?? []
                if (!tools.includes(data)) {
                  next[next.length - 1] = { ...last, tools: [...tools, data] }
                }
              }
              return next
            })
          } else if (eventType === 'text') {
            setMessages(prev => {
              const next = [...prev]
              const last = next[next.length - 1]
              if (last?.role === 'assistant') {
                next[next.length - 1] = { ...last, content: last.content + data }
              }
              return next
            })
            requestAnimationFrame(() => {
              const el = threadRef.current
              if (!el) return
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) {
                el.scrollTo({ top: el.scrollHeight })
              }
            })
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setMessages(prev => {
        const next = [...prev]
        next[next.length - 1] = {
          role: 'assistant',
          content: `Error: ${msg}`,
          repoScope: scopeAtSend,
        }
        return next
      })
    } finally {
      setStreaming(false)
      inputRef.current?.focus()
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  const lastMsg = messages[messages.length - 1]
  const isThinking =
    streaming &&
    lastMsg?.role === 'assistant' &&
    !lastMsg.content &&
    (lastMsg.tools?.length ?? 0) > 0
  const lastTool = lastMsg?.tools?.[lastMsg.tools!.length - 1]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Page header with repo scope selector */}
      <div className="page-hd">
        <div>
          <h1>Chat</h1>
          <div className="sub">
            Ask anything about your codebase — Claude searches symbols, reads source, and traces calls
          </div>
        </div>

        {/* Repo scope selector */}
        <div className="actions">
          <div className="scope-switch" role="tablist">
            <button
              role="tab"
              type="button"
              className={selectedRepo === null ? 'active' : ''}
              onClick={() => setSelectedRepo(null)}
              title="Search across all indexed repos"
            >
              All repos
            </button>
            {(repos ?? []).map(r => (
              <button
                key={r.id}
                role="tab"
                type="button"
                className={selectedRepo === r.id ? 'active' : ''}
                onClick={() => setSelectedRepo(r.id)}
                title={`Scope chat to ${r.id} (${r.nodes.toLocaleString()} nodes)`}
                style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: r.color,
                    marginRight: 5,
                    flexShrink: 0,
                  }}
                />
                {r.id}
              </button>
            ))}
          </div>

          {/* Active scope badge */}
          {activeRepo && (
            <span
              style={{
                fontSize: 11,
                fontFamily: 'var(--font-mono)',
                color: 'var(--fg-3)',
                padding: '0 8px',
                lineHeight: '28px',
                background: 'var(--bg-2)',
                border: '1px solid var(--line-1)',
                borderRadius: 6,
                whiteSpace: 'nowrap',
              }}
            >
              {activeRepo.nodes.toLocaleString()} nodes · {activeRepo.lang}
            </span>
          )}
        </div>
      </div>

      {/* Message thread */}
      <div
        ref={threadRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              margin: 'auto',
              textAlign: 'center',
              color: 'var(--fg-3)',
              paddingBottom: 60,
            }}
          >
            <div style={{ marginBottom: 14, opacity: 0.5 }}>
              <Icon name="chat" size={36} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--fg-2)', marginBottom: 6 }}>
              {selectedRepo
                ? `Asking about ${selectedRepo}`
                : 'Ask anything about your codebase'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--fg-3)', maxWidth: 400, margin: '0 auto 24px' }}>
              {selectedRepo
                ? `Searches and analysis will be scoped to ${selectedRepo}. Switch to "All repos" to search across everything.`
                : 'Select a specific repo above to scope the conversation, or ask across all repos.'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {STARTERS.map(s => (
                <button
                  key={s}
                  className="btn"
                  style={{ fontSize: 12 }}
                  onClick={() => { setInput(s); inputRef.current?.focus() }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start',
            }}
          >
            {m.role === 'assistant' ? (
              <div style={{ maxWidth: '78%', minWidth: 0 }}>
                {/* Tool activity pills */}
                {(m.tools?.length ?? 0) > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 7 }}>
                    {m.tools!.map((t, ti) => (
                      <span
                        key={ti}
                        style={{
                          fontSize: 10.5,
                          fontFamily: 'var(--font-mono)',
                          color: 'var(--fg-3)',
                          background: 'var(--bg-2)',
                          border: '1px solid var(--line-1)',
                          borderRadius: 4,
                          padding: '1px 6px',
                          animation:
                            streaming && !m.content && ti === m.tools!.length - 1
                              ? 'pulse 1.4s ease-in-out infinite'
                              : 'none',
                        }}
                      >
                        {TOOL_LABELS[t] ?? t}
                      </span>
                    ))}

                    {/* Repo scope tag on the tool row */}
                    {m.repoScope && (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontFamily: 'var(--font-mono)',
                          color: repos?.find(r => r.id === m.repoScope)?.color ?? 'var(--fg-3)',
                          background: 'var(--bg-2)',
                          border: `1px solid ${repos?.find(r => r.id === m.repoScope)?.color ?? 'var(--line-1)'}`,
                          borderRadius: 4,
                          padding: '1px 6px',
                        }}
                      >
                        {m.repoScope}
                      </span>
                    )}
                  </div>
                )}

                {/* Thinking state */}
                {isThinking && i === messages.length - 1 && (
                  <div
                    style={{ fontSize: 12, color: 'var(--fg-3)', fontFamily: 'var(--font-mono)', marginBottom: 6 }}
                    className="pulse"
                  >
                    {TOOL_LABELS[lastTool ?? ''] ?? lastTool ?? 'thinking'}…
                  </div>
                )}

                {/* Response bubble */}
                {(m.content || (!isThinking && streaming && i === messages.length - 1)) && (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: '4px 12px 12px 12px',
                      background: 'var(--bg-2)',
                      border: '1px solid var(--line-1)',
                      color: 'var(--fg-0)',
                      fontSize: 13.5,
                      lineHeight: 1.65,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {m.content || <span style={{ opacity: 0.4 }}>…</span>}
                    {streaming && i === messages.length - 1 && m.content && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 2,
                          height: '1em',
                          background: 'var(--fg-2)',
                          marginLeft: 2,
                          verticalAlign: 'text-bottom',
                          animation: 'chat-cursor 1s step-end infinite',
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ maxWidth: '72%' }}>
                {/* Scope badge on user bubble when a repo was selected */}
                {m.repoScope && (
                  <div
                    style={{
                      textAlign: 'right',
                      fontSize: 10.5,
                      fontFamily: 'var(--font-mono)',
                      color: repos?.find(r => r.id === m.repoScope)?.color ?? 'var(--fg-3)',
                      marginBottom: 4,
                      paddingRight: 2,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-block',
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: repos?.find(r => r.id === m.repoScope)?.color ?? 'var(--fg-3)',
                        marginRight: 4,
                        verticalAlign: 'middle',
                      }}
                    />
                    {m.repoScope}
                  </div>
                )}
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '12px 12px 4px 12px',
                    background: 'oklch(0.18 0.05 130)',
                    border: '1px solid oklch(0.35 0.10 125)',
                    color: 'oklch(0.75 0.16 125)',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {m.content}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Input bar */}
      <div
        style={{
          padding: '10px 28px 18px',
          borderTop: '1px solid var(--line-1)',
          background: 'var(--bg-1)',
        }}
      >
        {/* Active scope indicator above input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginBottom: 8,
            fontSize: 11,
            fontFamily: 'var(--font-mono)',
            color: activeRepo ? activeRepo.color : 'var(--fg-3)',
          }}
        >
          <span
            style={{
              display: 'inline-block',
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: activeRepo ? activeRepo.color : 'var(--fg-3)',
              flexShrink: 0,
            }}
          />
          {activeRepo
            ? `Scoped to ${activeRepo.id} · ${activeRepo.nodes.toLocaleString()} nodes`
            : `All repos${repos ? ` · ${repos.length} repos · ${repos.reduce((s, r) => s + r.nodes, 0).toLocaleString()} nodes` : ''}`}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'flex-end',
            background: 'var(--bg-2)',
            border: `1px solid ${activeRepo ? activeRepo.color + '66' : 'var(--line-1)'}`,
            borderRadius: 10,
            padding: '8px 10px',
            transition: 'border-color 0.2s',
          }}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              activeRepo
                ? `Ask about ${activeRepo.id}… (Enter to send)`
                : 'Ask about your codebase… (Enter to send, Shift+Enter for newline)'
            }
            rows={1}
            disabled={streaming}
            style={{
              flex: 1,
              background: 'transparent',
              border: 0,
              outline: 0,
              resize: 'none',
              fontSize: 13.5,
              lineHeight: 1.5,
              color: 'var(--fg-0)',
              maxHeight: 160,
              overflowY: 'auto',
              opacity: streaming ? 0.5 : 1,
            }}
            onInput={e => {
              const el = e.currentTarget
              el.style.height = 'auto'
              el.style.height = `${Math.min(el.scrollHeight, 160)}px`
            }}
          />
          <button
            className="btn primary"
            style={{ height: 32, width: 32, padding: 0, flexShrink: 0 }}
            onClick={send}
            disabled={streaming || !input.trim()}
            title="Send (Enter)"
          >
            <Icon name="arrowr" size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}

const STARTERS = [
  'What are the hotspots in this codebase?',
  'Walk me through the main entry points',
  'What are the top caveats I should fix?',
  'What API routes are exposed?',
  'How does data flow from the API to the database?',
  'Show me how the auth flow works',
]
