import { join } from 'node:path'
import { app, BrowserWindow, clipboard, ipcMain, nativeImage, shell } from 'electron'
import {
  compressPath,
  createDirectory,
  duplicatePath,
  getFileInfo,
  getFilePreview,
  getInitialState,
  movePaths,
  readDirectory,
  renamePath,
  validateAbsolutePath
} from './filesystem'
import { TerminalService } from './terminal-service'

const terminalService = new TerminalService()

function registerIpcHandlers(): void {
  ipcMain.handle('finder:get-initial-state', () => getInitialState())
  ipcMain.handle('finder:read-directory', (_event, path: unknown) => readDirectory(path))
  ipcMain.handle('finder:open-path', async (_event, path: unknown) => {
    validateAbsolutePath(path)
    return shell.openPath(path)
  })
  ipcMain.handle('finder:reveal-path', (_event, path: unknown) => {
    validateAbsolutePath(path)
    shell.showItemInFolder(path)
  })
  ipcMain.handle('finder:create-directory', (_event, parentPath: unknown, name: unknown) =>
    createDirectory(parentPath, name)
  )
  ipcMain.handle('finder:rename-path', (_event, path: unknown, name: unknown) => renamePath(path, name))
  ipcMain.handle('finder:move-to-trash', async (_event, path: unknown) => {
    validateAbsolutePath(path)
    await shell.trashItem(path)
  })
  ipcMain.handle('finder:duplicate-path', (_event, path: unknown) => duplicatePath(path))
  ipcMain.handle('finder:move-paths', (_event, paths: unknown, targetDirectory: unknown) =>
    movePaths(paths, targetDirectory)
  )
  ipcMain.handle('finder:compress-path', (_event, path: unknown) => compressPath(path))
  ipcMain.handle('finder:get-file-info', (_event, path: unknown) => getFileInfo(path))
  ipcMain.handle('finder:get-file-preview', (_event, path: unknown) => getFilePreview(path))
  ipcMain.handle('finder:get-file-thumbnail', async (_event, path: unknown, size: unknown) => {
    validateAbsolutePath(path)
    const normalizedSize = typeof size === 'number' ? Math.max(16, Math.min(256, Math.floor(size))) : 64
    try {
      const thumbnail = await nativeImage.createThumbnailFromPath(path, {
        width: normalizedSize,
        height: normalizedSize
      })
      if (!thumbnail.isEmpty()) return thumbnail.toDataURL()
    } catch {
      // Fall back to the file-type icon when Quick Look cannot create a thumbnail.
    }
    return (await app.getFileIcon(path, { size: normalizedSize >= 64 ? 'large' : 'normal' })).toDataURL()
  })
  ipcMain.handle('finder:copy-text', (_event, text: unknown) => {
    if (typeof text !== 'string') throw new TypeError('Expected text to copy')
    clipboard.writeText(text)
  })
  ipcMain.handle('terminal:create', (event, options) => terminalService.create(event.sender, options))
  ipcMain.on('terminal:write', (event, id, data) => terminalService.write(event.sender, id, data))
  ipcMain.on('terminal:resize', (event, id, cols, rows) => terminalService.resize(event.sender, id, cols, rows))
  ipcMain.on('terminal:kill', (event, id) => terminalService.kill(event.sender, id))
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 760,
    minHeight: 520,
    title: 'Shadow Finder',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 17 },
    backgroundColor: '#f3f3f3',
    vibrancy: 'sidebar',
    visualEffectState: 'active',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  const webContents = window.webContents

  webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  webContents.on('preload-error', (_event, preloadPath, preloadError) => {
    console.error(`Failed to load preload script at ${preloadPath}`, preloadError)
  })
  webContents.on('console-message', (_event, level, message) => {
    if (level >= 2) {
      console.error(`[renderer:${level}] ${message}`)
    }
  })
  webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedUrl) => {
    console.error(`Failed to load ${validatedUrl}: ${errorCode} ${errorDescription}`)
  })
  webContents.on('will-navigate', (event, url) => {
    const developmentUrl = process.env.ELECTRON_RENDERER_URL
    if (url.startsWith('file://') || (developmentUrl && url.startsWith(developmentUrl))) return
    event.preventDefault()
  })
  window.on('closed', () => terminalService.killOwnedBy(webContents))

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}

app.whenReady().then(() => {
  registerIpcHandlers()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
