import { spawn } from 'child_process'
import { existsSync, mkdirSync } from 'fs'
import { homedir } from 'os'
import path from 'path'

// Where repos are cloned. Override with GORTEX_REPOS_DIR env var.
const REPOS_DIR =
  process.env.GORTEX_REPOS_DIR || path.join(homedir(), 'gortex-repos')

// Gortex HTTP server URL — same source of truth as the browser-side api.ts.
const SERVER_URL =
  process.env.NEXT_PUBLIC_GORTEX_URL ||
  process.env.NEXT_PUBLIC_GORTEX_WEB_URL ||
  'http://localhost:4747'

const AUTH_TOKEN = process.env.NEXT_PUBLIC_GORTEX_TOKEN || ''

// Only allow https://github.com/<owner>/<repo>[.git]
const GITHUB_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(\.git)?$/

const enc = new TextEncoder()

function sse(event: string, data: string): Uint8Array {
  return enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

// Runs a command and streams each output line to `onLine`.
// Uses spawn with an args array — never a shell string — to prevent injection.
function run(
  bin: string,
  args: string[],
  cwd: string,
  onLine: (line: string) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const feed = (buf: Buffer) =>
      buf.toString().split('\n').filter(Boolean).forEach(onLine)
    child.stdout.on('data', feed)
    child.stderr.on('data', feed)
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) resolve()
      else reject(new Error(`\`${bin} ${args[0]}\` exited with code ${code}`))
    })
  })
}

// Calls the gortex server's track_repository tool, which indexes immediately
// AND persists to config — so the running HTTP server reflects the new repo
// without a restart. This is the correct path; the CLI `gortex track/index`
// only updates the daemon process, not the HTTP server.
async function serverTrack(repoPath: string): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (AUTH_TOKEN) headers['Authorization'] = `Bearer ${AUTH_TOKEN}`
  const res = await fetch(`${SERVER_URL}/v1/tools/track_repository`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ arguments: { path: repoPath } }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`track_repository failed (${res.status}): ${text}`)
  }
  const data = await res.json() as { isError?: boolean; content?: { text: string }[] }
  if (data.isError) {
    throw new Error(data.content?.[0]?.text || 'track_repository returned an error')
  }
}

export async function POST(request: Request): Promise<Response> {
  const body = await request.json() as { url?: string }
  const url = (body.url ?? '').trim()

  const match = url.match(GITHUB_RE)
  if (!match) {
    return new Response(
      JSON.stringify({ error: 'Please enter a valid GitHub URL (https://github.com/owner/repo)' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const [, owner, repo] = match
  const label = `${owner}/${repo}`
  const cloneDir = path.join(REPOS_DIR, `${owner}__${repo}`)

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: string, data: string) =>
        controller.enqueue(sse(event, data))

      try {
        // Ensure base repos dir exists
        mkdirSync(REPOS_DIR, { recursive: true })

        // Clone or pull
        if (existsSync(cloneDir)) {
          emit('status', `${label} already cloned — pulling latest changes…`)
          await run('git', ['pull', '--ff-only'], cloneDir, l => emit('log', l))
        } else {
          emit('status', `Cloning ${label}…`)
          const cloneUrl = url.endsWith('.git') ? url : `${url}.git`
          await run('git', ['clone', '--progress', cloneUrl, cloneDir], REPOS_DIR, l => emit('log', l))
          emit('status', 'Clone complete.')
        }

        // Register and index via the HTTP server's track_repository tool.
        // This talks directly to the running gortex server (port 4747) so
        // the new repo is live immediately — no server restart needed.
        emit('status', `Indexing ${label} (this can take a few minutes for large repos)…`)
        await serverTrack(cloneDir)

        emit('done', `${label} is ready.`)
      } catch (err) {
        emit('error', err instanceof Error ? err.message : String(err))
      } finally {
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
