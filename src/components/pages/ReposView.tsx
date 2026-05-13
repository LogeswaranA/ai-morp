'use client'

import { useRef, useState } from 'react'
import { useRepos } from '@/lib/hooks'
import { Icon } from '@/components/primitives/Icon'

type Phase = 'idle' | 'running' | 'done' | 'error'

export function ReposView() {
  const { data: repos, refetch } = useRepos()
  const [url, setUrl] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [status, setStatus] = useState('')
  const [logs, setLogs] = useState<string[]>([])
  const logRef = useRef<HTMLDivElement>(null)

  function appendLog(line: string) {
    setLogs(prev => [...prev, line])
    requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
    })
  }

  async function handleClone(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim() || phase === 'running') return

    setPhase('running')
    setStatus('Starting…')
    setLogs([])

    try {
      const res = await fetch('/api/repos/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      })

      if (!res.ok) {
        const err = await res.json() as { error: string }
        setStatus(err.error)
        setPhase('error')
        return
      }

      if (!res.body) { setPhase('error'); return }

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

          if (eventType === 'status') setStatus(data)
          else if (eventType === 'log') appendLog(data)
          else if (eventType === 'done') {
            setStatus(data)
            setPhase('done')
            refetch()
          } else if (eventType === 'error') {
            setStatus(data)
            setPhase('error')
          }
        }
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Unknown error')
      setPhase('error')
    }
  }

  function reset() {
    setPhase('idle')
    setStatus('')
    setLogs([])
    setUrl('')
  }

  const statusColor =
    phase === 'done'  ? 'var(--ok)'     :
    phase === 'error' ? 'var(--danger)' :
    phase === 'running' ? 'var(--accent)' :
    'var(--fg-2)'

  return (
    <>
      <div className="page-hd">
        <div>
          <h1>Repositories</h1>
          <div className="sub">Indexed repos — add a GitHub repo to clone, track, and index it automatically</div>
        </div>
      </div>

      <div style={{ padding: '22px 24px', overflow: 'auto' }}>

        {/* Add repo form */}
        <div className="card" style={{ marginBottom: 24 }}>
          <div className="card-hd">
            <Icon name="plus" size={13} />
            <span className="ti">Add GitHub repository</span>
          </div>
          <div className="card-bd">
            <form onSubmit={handleClone} style={{ display: 'flex', gap: 8, marginBottom: phase !== 'idle' ? 16 : 0 }}>
              <input
                className="btn"
                style={{ flex: 1, textAlign: 'left', fontFamily: 'var(--font-mono)', fontSize: 13 }}
                placeholder="https://github.com/owner/repo"
                value={url}
                onChange={e => setUrl(e.target.value)}
                disabled={phase === 'running'}
              />
              <button
                type="submit"
                className="btn primary"
                disabled={phase === 'running' || !url.trim()}
                style={{ whiteSpace: 'nowrap' }}
              >
                {phase === 'running' ? 'Working…' : 'Clone & Index'}
              </button>
              {(phase === 'done' || phase === 'error') && (
                <button type="button" className="btn" onClick={reset}>Reset</button>
              )}
            </form>

            {/* Progress area */}
            {phase !== 'idle' && (
              <div>
                {/* Status line */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  fontSize: 12, marginBottom: 8,
                }}>
                  {phase === 'running' && (
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
                      background: 'var(--accent)', animation: 'pulse 1.4s ease-in-out infinite' }} />
                  )}
                  {phase === 'done' && <Icon name="check" size={13} />}
                  {phase === 'error' && <Icon name="warn" size={13} />}
                  <span style={{ color: statusColor, fontWeight: 500 }}>{status}</span>
                </div>

                {/* Log terminal */}
                {logs.length > 0 && (
                  <div
                    ref={logRef}
                    style={{
                      background: 'var(--bg-3)',
                      border: '1px solid var(--line-1)',
                      borderRadius: 6,
                      padding: '10px 12px',
                      maxHeight: 220,
                      overflowY: 'auto',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11.5,
                      lineHeight: 1.6,
                      color: 'var(--fg-2)',
                    }}
                  >
                    {logs.map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                    {phase === 'running' && (
                      <span style={{ opacity: 0.5 }} className="pulse">▌</span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{ marginTop: 10, fontSize: 11, color: 'var(--fg-3)' }}>
              Repos are cloned into <code style={{ fontFamily: 'var(--font-mono)' }}>~/gortex-repos/</code> by default.
              Override with <code style={{ fontFamily: 'var(--font-mono)' }}>GORTEX_REPOS_DIR</code> env var.
              Private repos require git credentials configured on the server.
            </div>
          </div>
        </div>

        {/* Indexed repos table */}
        <div className="card" style={{ padding: 0 }}>
          <div className="card-hd" style={{ padding: '12px 16px' }}>
            <Icon name="graph" size={13} />
            <span className="ti">Indexed repositories</span>
            <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--fg-3)' }}>
              {repos ? `${repos.length} repo${repos.length !== 1 ? 's' : ''}` : '…'}
            </span>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 16 }} />
                <th>Repository</th>
                <th>Language</th>
                <th className="num">Nodes</th>
                <th className="num">Edges</th>
                <th className="num">Functions</th>
                <th className="num">Types</th>
              </tr>
            </thead>
            <tbody>
              {!repos && (
                <tr><td colSpan={7} className="faint" style={{ padding: 14 }}>Loading…</td></tr>
              )}
              {repos?.length === 0 && (
                <tr><td colSpan={7} className="faint" style={{ padding: 14 }}>No repos indexed yet. Add one above.</td></tr>
              )}
              {(repos ?? []).map(r => (
                <tr key={r.id}>
                  <td>
                    <span style={{
                      display: 'inline-block', width: 8, height: 8,
                      borderRadius: '50%', background: r.color,
                    }} />
                  </td>
                  <td>
                    <span className="mono" style={{ color: 'var(--fg-0)', fontWeight: 500 }}>{r.id}</span>
                    {r.owner && (
                      <span className="faint" style={{ fontSize: 11, marginLeft: 8 }}>{r.owner}</span>
                    )}
                  </td>
                  <td><span className="tag-dim">{r.lang || '—'}</span></td>
                  <td className="num">{r.nodes.toLocaleString()}</td>
                  <td className="num">{r.edges.toLocaleString()}</td>
                  <td className="num">{r.funcs.toLocaleString()}</td>
                  <td className="num">{r.types.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
