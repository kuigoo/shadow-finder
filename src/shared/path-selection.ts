import type { FileEntry } from './contracts'

export function resolveTerminalCwd(currentDirectory: string, selectedEntry: FileEntry | null): string {
  return selectedEntry?.kind === 'directory' ? selectedEntry.path : currentDirectory
}

export function getDisplayName(path: string): string {
  if (path === '/') return 'Macintosh HD'
  const segments = path.split('/').filter(Boolean)
  return segments.at(-1) ?? path
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '—'
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  const precision = exponent === 0 || value >= 10 ? 0 : 1
  return `${value.toFixed(precision)} ${units[exponent]}`
}
