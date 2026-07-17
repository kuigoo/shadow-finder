export type FileKind = 'directory' | 'file'

export interface FileEntry {
  name: string
  path: string
  kind: FileKind
  size: number
  modifiedAt: number
  isHidden: boolean
  isSymbolicLink: boolean
  extension: string
}

export interface DirectorySnapshot {
  path: string
  parentPath: string | null
  entries: FileEntry[]
}

export interface FavoriteLocation {
  id: string
  label: string
  path: string
  icon: 'home' | 'desktop' | 'documents' | 'downloads' | 'folder'
}

export interface InitialState {
  homePath: string
  favorites: FavoriteLocation[]
}

export interface FileInfo {
  path: string
  name: string
  kind: FileKind
  size: number
  createdAt: number
  modifiedAt: number
  accessedAt: number
  permissions: string
}

export type FilePreview =
  | { type: 'image'; dataUrl: string }
  | { type: 'text'; content: string; truncated: boolean }
  | { type: 'unsupported' }

export interface TerminalCreateOptions {
  cwd: string
  cols: number
  rows: number
}

export interface TerminalSession {
  id: string
  cwd: string
  shell: string
}

export interface TerminalDataEvent {
  id: string
  data: string
}

export interface TerminalExitEvent {
  id: string
  exitCode: number
}

export interface FinderApi {
  platform: string
  getInitialState: () => Promise<InitialState>
  readDirectory: (path: string) => Promise<DirectorySnapshot>
  openPath: (path: string) => Promise<string>
  revealPath: (path: string) => Promise<void>
  createDirectory: (parentPath: string, name: string) => Promise<string>
  renamePath: (path: string, name: string) => Promise<string>
  moveToTrash: (path: string) => Promise<void>
  duplicatePath: (path: string) => Promise<string>
  movePaths: (paths: string[], targetDirectory: string) => Promise<string[]>
  compressPath: (path: string) => Promise<string>
  getFileInfo: (path: string) => Promise<FileInfo>
  getFilePreview: (path: string) => Promise<FilePreview>
  getFileThumbnail: (path: string, size: number) => Promise<string>
  copyText: (text: string) => Promise<void>
  createTerminal: (options: TerminalCreateOptions) => Promise<TerminalSession>
  writeTerminal: (id: string, data: string) => void
  resizeTerminal: (id: string, cols: number, rows: number) => void
  killTerminal: (id: string) => void
  onTerminalData: (listener: (event: TerminalDataEvent) => void) => () => void
  onTerminalExit: (listener: (event: TerminalExitEvent) => void) => () => void
}
