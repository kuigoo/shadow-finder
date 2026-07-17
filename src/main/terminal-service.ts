import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import type { IPty } from 'node-pty'
import * as pty from 'node-pty'
import type { WebContents } from 'electron'
import type { TerminalCreateOptions, TerminalSession } from '../shared/contracts'
import { validateAbsolutePath } from './filesystem'

interface SessionRecord {
  pty: IPty
  owner: WebContents
}

function normalizeDimension(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.max(2, Math.min(500, Math.floor(value)))
}

export class TerminalService {
  private readonly sessions = new Map<string, SessionRecord>()

  async create(owner: WebContents, options: TerminalCreateOptions): Promise<TerminalSession> {
    validateAbsolutePath(options.cwd)
    const cwdStats = await stat(options.cwd)
    if (!cwdStats.isDirectory()) throw new Error(`Terminal cwd is not a directory: ${options.cwd}`)

    const shell = process.env.SHELL || '/bin/zsh'
    const id = randomUUID()
    const terminal = pty.spawn(shell, ['-l'], {
      name: 'xterm-256color',
      cols: normalizeDimension(options.cols, 80),
      rows: normalizeDimension(options.rows, 24),
      cwd: options.cwd,
      env: {
        ...process.env,
        TERM: 'xterm-256color',
        COLORTERM: 'truecolor'
      } as Record<string, string>
    })

    this.sessions.set(id, { pty: terminal, owner })
    terminal.onData((data) => {
      if (!owner.isDestroyed()) owner.send('terminal:data', { id, data })
    })
    terminal.onExit(({ exitCode }) => {
      this.sessions.delete(id)
      if (!owner.isDestroyed()) owner.send('terminal:exit', { id, exitCode })
    })

    return { id, cwd: options.cwd, shell }
  }

  write(owner: WebContents, id: unknown, data: unknown): void {
    if (typeof id !== 'string' || typeof data !== 'string') return
    const session = this.sessions.get(id)
    if (session?.owner === owner) session.pty.write(data)
  }

  resize(owner: WebContents, id: unknown, cols: unknown, rows: unknown): void {
    if (typeof id !== 'string') return
    const session = this.sessions.get(id)
    if (session?.owner !== owner) return
    session.pty.resize(normalizeDimension(cols, 80), normalizeDimension(rows, 24))
  }

  kill(owner: WebContents, id: unknown): void {
    if (typeof id !== 'string') return
    const session = this.sessions.get(id)
    if (session?.owner !== owner) return
    this.sessions.delete(id)
    session.pty.kill()
  }

  killOwnedBy(owner: WebContents): void {
    for (const [id, session] of this.sessions) {
      if (session.owner !== owner) continue
      this.sessions.delete(id)
      session.pty.kill()
    }
  }
}
