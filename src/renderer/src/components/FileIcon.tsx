import {
  Archive,
  Braces,
  File,
  FileCode2,
  FileImage,
  FileJson,
  FileMusic,
  FileText,
  FileVideo,
  Folder
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FileEntry } from '@shared/contracts'

interface FileIconProps {
  entry: FileEntry
  size?: number
  native?: boolean
}

const thumbnailCache = new Map<string, string>()

const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic', 'avif'])
const videoExtensions = new Set(['mp4', 'mov', 'mkv', 'webm', 'avi'])
const audioExtensions = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'])
const archiveExtensions = new Set(['zip', 'tar', 'gz', '7z', 'rar', 'dmg'])
const codeExtensions = new Set(['ts', 'tsx', 'js', 'jsx', 'rs', 'go', 'py', 'css', 'html', 'sh'])
const textExtensions = new Set(['md', 'txt', 'rtf', 'pdf', 'doc', 'docx'])

export function FileIcon({ entry, size = 20, native = false }: FileIconProps): React.JSX.Element {
  const [thumbnail, setThumbnail] = useState(() => thumbnailCache.get(`${entry.path}:${size}`) ?? '')

  useEffect(() => {
    if (!native) return
    const cacheKey = `${entry.path}:${size}`
    const cached = thumbnailCache.get(cacheKey)
    if (cached) {
      setThumbnail(cached)
      return
    }
    let cancelled = false
    void window.finder
      .getFileThumbnail(entry.path, size)
      .then((dataUrl) => {
        if (cancelled) return
        thumbnailCache.set(cacheKey, dataUrl)
        setThumbnail(dataUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [entry.path, native, size])

  if (native && thumbnail) {
    return <img className="file-icon native-file-icon" src={thumbnail} width={size} height={size} alt="" />
  }
  if (entry.kind === 'directory') return <Folder size={size} fill="currentColor" className="file-icon folder-icon" />
  if (imageExtensions.has(entry.extension)) return <FileImage size={size} className="file-icon image-icon" />
  if (videoExtensions.has(entry.extension)) return <FileVideo size={size} className="file-icon video-icon" />
  if (audioExtensions.has(entry.extension)) return <FileMusic size={size} className="file-icon audio-icon" />
  if (archiveExtensions.has(entry.extension)) return <Archive size={size} className="file-icon archive-icon" />
  if (entry.extension === 'json') return <FileJson size={size} className="file-icon code-icon" />
  if (codeExtensions.has(entry.extension)) return <FileCode2 size={size} className="file-icon code-icon" />
  if (entry.extension === 'toml' || entry.extension === 'yaml' || entry.extension === 'yml') {
    return <Braces size={size} className="file-icon code-icon" />
  }
  if (textExtensions.has(entry.extension)) return <FileText size={size} className="file-icon text-icon" />
  return <File size={size} className="file-icon generic-icon" />
}
