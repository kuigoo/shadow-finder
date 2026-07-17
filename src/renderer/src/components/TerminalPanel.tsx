import { useEffect, useRef, useState } from 'react'
import { RotateCw, X } from 'lucide-react'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'

interface TerminalPanelProps {
  cwd: string
  onClose: () => void
}

export function TerminalPanel({ cwd, onClose }: TerminalPanelProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const sessionIdRef = useRef<string | null>(null)
  const [restartKey, setRestartKey] = useState(0)
  const [height, setHeight] = useState(280)
  const [status, setStatus] = useState<'starting' | 'running' | 'exited'>('starting')

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    setStatus('starting')
    const terminal = new Terminal({
      allowProposedApi: false,
      cursorBlink: true,
      cursorStyle: 'bar',
      fontFamily: "'SFMono-Regular', 'SF Mono', Menlo, monospace",
      fontSize: 12.5,
      lineHeight: 1.25,
      scrollback: 5000,
      theme: {
        background: '#17191d',
        foreground: '#d9dde5',
        cursor: '#8ab4f8',
        selectionBackground: '#3f5f86',
        black: '#25282e',
        red: '#ff6b6b',
        green: '#69db7c',
        yellow: '#ffd43b',
        blue: '#74c0fc',
        magenta: '#da77f2',
        cyan: '#66d9e8',
        white: '#f1f3f5'
      }
    })
    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)
    terminal.open(container)

    const fit = (): void => {
      if (!container.isConnected) return
      fitAddon.fit()
      const id = sessionIdRef.current
      if (id) window.finder.resizeTerminal(id, terminal.cols, terminal.rows)
    }

    const stopData = window.finder.onTerminalData(({ id, data }) => {
      if (sessionIdRef.current === null || sessionIdRef.current === id) terminal.write(data)
    })
    const stopExit = window.finder.onTerminalExit(({ id, exitCode }) => {
      if (sessionIdRef.current !== id) return
      terminal.writeln(`\r\n\x1b[90m[Process exited with code ${exitCode}]\x1b[0m`)
      setStatus('exited')
    })

    const inputDisposable = terminal.onData((data) => {
      const id = sessionIdRef.current
      if (id) window.finder.writeTerminal(id, data)
    })
    const resizeObserver = new ResizeObserver(fit)
    resizeObserver.observe(container)

    fit()
    void window.finder
      .createTerminal({ cwd, cols: terminal.cols, rows: terminal.rows })
      .then((session) => {
        sessionIdRef.current = session.id
        setStatus('running')
        fit()
        terminal.focus()
      })
      .catch((error: unknown) => {
        terminal.writeln(`\x1b[31mUnable to start terminal: ${getErrorMessage(error)}\x1b[0m`)
        setStatus('exited')
      })

    return () => {
      const id = sessionIdRef.current
      sessionIdRef.current = null
      if (id) window.finder.killTerminal(id)
      resizeObserver.disconnect()
      inputDisposable.dispose()
      stopData()
      stopExit()
      terminal.dispose()
    }
  }, [cwd, restartKey])

  const startResize = (event: React.PointerEvent): void => {
    event.preventDefault()
    const startY = event.clientY
    const startHeight = height
    const onMove = (moveEvent: PointerEvent): void => {
      setHeight(Math.max(160, Math.min(window.innerHeight * 0.7, startHeight + startY - moveEvent.clientY)))
    }
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <section className="terminal-panel" style={{ height }} aria-label="Terminal panel">
      <div className="terminal-resize-handle" onPointerDown={startResize} />
      <header className="terminal-header">
        <div className="terminal-title">
          <span className={`terminal-status ${status}`} />
          <span>Terminal</span>
          <span className="terminal-cwd" title={cwd}>{cwd}</span>
        </div>
        <div className="terminal-actions">
          <button className="terminal-button" onClick={() => setRestartKey((key) => key + 1)} title="Restart shell">
            <RotateCw size={13} />
          </button>
          <button className="terminal-button" onClick={onClose} title="Close terminal">
            <X size={14} />
          </button>
        </div>
      </header>
      <div className="terminal-container" ref={containerRef} />
    </section>
  )
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
