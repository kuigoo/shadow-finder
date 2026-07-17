import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, X } from 'lucide-react'
import type { FileEntry, FileInfo, FilePreview } from '@shared/contracts'
import { formatFileSize } from '@shared/path-selection'
import { FileIcon } from './FileIcon'

interface QuickLookProps {
  entry: FileEntry
  onClose: () => void
  onOpen: () => void
}

export function QuickLook({ entry, onClose, onOpen }: QuickLookProps): React.JSX.Element {
  const [preview, setPreview] = useState<FilePreview | null>(null)
  const [info, setInfo] = useState<FileInfo | null>(null)

  useEffect(() => {
    let cancelled = false
    setPreview(null)
    void Promise.all([window.finder.getFilePreview(entry.path), window.finder.getFileInfo(entry.path)])
      .then(([nextPreview, nextInfo]) => {
        if (cancelled) return
        setPreview(nextPreview)
        setInfo(nextInfo)
      })
      .catch(() => {
        if (!cancelled) setPreview({ type: 'unsupported' })
      })
    return () => {
      cancelled = true
    }
  }, [entry.path])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' || event.key === ' ') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  return createPortal(
    <div className="quick-look-backdrop" onDoubleClick={onClose}>
      <section className="quick-look-window" aria-label={`Quick Look: ${entry.name}`} onDoubleClick={(event) => event.stopPropagation()}>
        <header className="quick-look-header">
          <div className="quick-look-title">
            <FileIcon entry={entry} size={20} native />
            <span>{entry.name}</span>
          </div>
          <div className="quick-look-actions">
            <button onClick={onOpen} title="Open"><ExternalLink size={15} /></button>
            <button onClick={onClose} title="Close"><X size={16} /></button>
          </div>
        </header>
        <div className="quick-look-content">
          {!preview && <div className="preview-loading">Loading preview…</div>}
          {preview?.type === 'image' && <img src={preview.dataUrl} alt={entry.name} />}
          {preview?.type === 'text' && (
            <pre>{preview.content}{preview.truncated ? '\n\n…' : ''}</pre>
          )}
          {preview?.type === 'unsupported' && (
            <div className="preview-placeholder">
              <FileIcon entry={entry} size={112} native />
              <strong>{entry.name}</strong>
              <span>{entry.kind === 'directory' ? 'Folder' : entry.extension.toUpperCase() || 'Document'}</span>
            </div>
          )}
        </div>
        <footer className="quick-look-footer">
          <span>{info ? formatFileSize(info.size) : ''}</span>
          <span>{info ? new Date(info.modifiedAt).toLocaleString() : ''}</span>
        </footer>
      </section>
    </div>,
    document.body
  )
}

interface FileInfoDialogProps {
  entry: FileEntry
  onClose: () => void
}

export function FileInfoDialog({ entry, onClose }: FileInfoDialogProps): React.JSX.Element {
  const [info, setInfo] = useState<FileInfo | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.finder.getFileInfo(entry.path).then((nextInfo) => {
      if (!cancelled) setInfo(nextInfo)
    })
    return () => {
      cancelled = true
    }
  }, [entry.path])

  return createPortal(
    <div className="info-dialog-backdrop" onMouseDown={onClose}>
      <section className="info-dialog" aria-label={`Get Info: ${entry.name}`} onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <span>Info</span>
          <button onClick={onClose}><X size={15} /></button>
        </header>
        <div className="info-dialog-hero">
          <FileIcon entry={entry} size={64} native />
          <div><strong>{entry.name}</strong><span>{entry.path}</span></div>
        </div>
        <dl>
          <dt>Kind</dt><dd>{entry.kind === 'directory' ? 'Folder' : `${entry.extension.toUpperCase() || 'Document'} file`}</dd>
          <dt>Size</dt><dd>{info ? formatFileSize(info.size) : 'Loading…'}</dd>
          <dt>Created</dt><dd>{info ? new Date(info.createdAt).toLocaleString() : '—'}</dd>
          <dt>Modified</dt><dd>{info ? new Date(info.modifiedAt).toLocaleString() : '—'}</dd>
          <dt>Permissions</dt><dd>{info?.permissions ?? '—'}</dd>
        </dl>
      </section>
    </div>,
    document.body
  )
}
