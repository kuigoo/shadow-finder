import { contextBridge, ipcRenderer } from 'electron'
import type { FinderApi, TerminalDataEvent, TerminalExitEvent } from '../shared/contracts'

const api: FinderApi = {
  platform: process.platform,
  getInitialState: () => ipcRenderer.invoke('finder:get-initial-state'),
  readDirectory: (path) => ipcRenderer.invoke('finder:read-directory', path),
  openPath: (path) => ipcRenderer.invoke('finder:open-path', path),
  revealPath: (path) => ipcRenderer.invoke('finder:reveal-path', path),
  createDirectory: (parentPath, name) => ipcRenderer.invoke('finder:create-directory', parentPath, name),
  renamePath: (path, name) => ipcRenderer.invoke('finder:rename-path', path, name),
  moveToTrash: (path) => ipcRenderer.invoke('finder:move-to-trash', path),
  duplicatePath: (path) => ipcRenderer.invoke('finder:duplicate-path', path),
  movePaths: (paths, targetDirectory) => ipcRenderer.invoke('finder:move-paths', paths, targetDirectory),
  compressPath: (path) => ipcRenderer.invoke('finder:compress-path', path),
  getFileInfo: (path) => ipcRenderer.invoke('finder:get-file-info', path),
  getFilePreview: (path) => ipcRenderer.invoke('finder:get-file-preview', path),
  getFileThumbnail: (path, size) => ipcRenderer.invoke('finder:get-file-thumbnail', path, size),
  copyText: (text) => ipcRenderer.invoke('finder:copy-text', text),
  createTerminal: (options) => ipcRenderer.invoke('terminal:create', options),
  writeTerminal: (id, data) => ipcRenderer.send('terminal:write', id, data),
  resizeTerminal: (id, cols, rows) => ipcRenderer.send('terminal:resize', id, cols, rows),
  killTerminal: (id) => ipcRenderer.send('terminal:kill', id),
  onTerminalData: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: TerminalDataEvent): void => listener(payload)
    ipcRenderer.on('terminal:data', handler)
    return () => ipcRenderer.removeListener('terminal:data', handler)
  },
  onTerminalExit: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: TerminalExitEvent): void => listener(payload)
    ipcRenderer.on('terminal:exit', handler)
    return () => ipcRenderer.removeListener('terminal:exit', handler)
  }
}

contextBridge.exposeInMainWorld('finder', api)
