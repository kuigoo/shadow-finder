import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns3,
  FolderOpen,
  Grid2X2,
  HardDrive,
  List,
  MoreHorizontal,
  PanelBottom,
  Plus,
  RefreshCw,
  Search,
  Sidebar as SidebarIcon
} from 'lucide-react'
import type { DirectorySnapshot, FavoriteLocation, FileEntry } from '@shared/contracts'
import {
  buildTreeRows,
  filterEntries,
  sortEntries,
  updateSelection,
  type SortDescriptor,
  type SortField
} from '@shared/finder-view'
import {
  FAVORITES_STORAGE_KEY,
  addFavoritePaths,
  moveFavoriteToEnd,
  reorderFavorite,
  restoreFavorites,
  type FavoriteDropPosition
} from '@shared/favorites'
import { getDisplayName, resolveTerminalCwd } from '@shared/path-selection'
import { ContextMenu, type ContextMenuAction } from './components/ContextMenu'
import { FavoritesSidebar } from './components/FavoritesSidebar'
import {
  FinderColumnView,
  FinderGridView,
  FinderListView
} from './components/FinderViews'
import { FileInfoDialog, QuickLook } from './components/QuickLook'
import { TerminalPanel } from './components/TerminalPanel'

type ViewMode = 'list' | 'grid' | 'column'

interface Breadcrumb {
  label: string
  path: string
}

interface ContextMenuState {
  x: number
  y: number
  entry: FileEntry
}

export default function App(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<DirectorySnapshot | null>(null)
  const [favorites, setFavorites] = useState<FavoriteLocation[]>([])
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set())
  const [primaryEntry, setPrimaryEntry] = useState<FileEntry | null>(null)
  const [anchorPath, setAnchorPath] = useState<string | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const historyRef = useRef({ paths: [] as string[], index: -1 })
  const currentDirectoryRef = useRef('')
  const requestIdRef = useRef(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const favoritesReadyRef = useRef(false)

  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [sort, setSort] = useState<SortDescriptor>({ field: 'name', direction: 'ascending' })
  const [query, setQuery] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set())
  const [childrenByPath, setChildrenByPath] = useState<Map<string, readonly FileEntry[]>>(() => new Map())
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set())

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [quickLookEntry, setQuickLookEntry] = useState<FileEntry | null>(null)
  const [infoEntry, setInfoEntry] = useState<FileEntry | null>(null)
  const [editingEntry, setEditingEntry] = useState<FileEntry | null>(null)
  const [editingName, setEditingName] = useState('')
  const [terminalOpen, setTerminalOpen] = useState(false)
  const [terminalCwd, setTerminalCwd] = useState('')

  const currentDirectory = snapshot?.path ?? ''
  const visibleRootEntries = useMemo(
    () => sortEntries(filterEntries(snapshot?.entries ?? [], showHidden, query), sort),
    [query, showHidden, snapshot?.entries, sort]
  )
  const orderedEntries = useMemo(() => {
    if (!snapshot) return []
    if (viewMode === 'list') {
      return buildTreeRows(snapshot.entries, expandedPaths, childrenByPath, sort, showHidden, query).map(
        ({ entry }) => entry
      )
    }
    return visibleRootEntries
  }, [childrenByPath, expandedPaths, query, showHidden, snapshot, sort, viewMode, visibleRootEntries])

  const clearSelection = useCallback((): void => {
    setSelectedPaths(new Set())
    setPrimaryEntry(null)
    setAnchorPath(null)
    setEditingEntry(null)
  }, [])

  const changeQuery = useCallback(
    (value: string): void => {
      setQuery(value)
      clearSelection()
    },
    [clearSelection]
  )

  const toggleHidden = useCallback((): void => {
    setShowHidden((visible) => !visible)
    clearSelection()
  }, [clearSelection])

  const commitHistory = useCallback((paths: string[], index: number): void => {
    historyRef.current = { paths, index }
    setHistory(paths)
    setHistoryIndex(index)
  }, [])

  const loadDirectory = useCallback(
    async (path: string, preserveViewState = false): Promise<DirectorySnapshot | null> => {
      const requestId = ++requestIdRef.current
      setLoading(true)
      setError(null)
      try {
        const nextSnapshot = await window.finder.readDirectory(path)
        if (requestId !== requestIdRef.current) return null
        currentDirectoryRef.current = nextSnapshot.path
        setSnapshot(nextSnapshot)
        clearSelection()
        if (!preserveViewState) {
          setExpandedPaths(new Set())
          setChildrenByPath(new Map())
        }
        return nextSnapshot
      } catch (loadError) {
        if (requestId === requestIdRef.current) setError(getErrorMessage(loadError))
        return null
      } finally {
        if (requestId === requestIdRef.current) setLoading(false)
      }
    },
    [clearSelection]
  )

  const navigateTo = useCallback(
    async (path: string, mode: 'push' | 'replace' = 'push'): Promise<void> => {
      if (path === currentDirectoryRef.current && mode === 'push') return
      const loaded = await loadDirectory(path)
      if (!loaded) return
      const current = historyRef.current
      if (mode === 'replace') {
        commitHistory([path], 0)
        return
      }
      const nextPaths = [...current.paths.slice(0, current.index + 1), path]
      commitHistory(nextPaths, nextPaths.length - 1)
    },
    [commitHistory, loadDirectory]
  )

  const navigateHistory = useCallback(
    async (offset: -1 | 1): Promise<void> => {
      const current = historyRef.current
      const targetIndex = current.index + offset
      const targetPath = current.paths[targetIndex]
      if (!targetPath) return
      const loaded = await loadDirectory(targetPath)
      if (loaded) commitHistory(current.paths, targetIndex)
    },
    [commitHistory, loadDirectory]
  )

  const refresh = useCallback(async (): Promise<void> => {
    const path = currentDirectoryRef.current
    if (!path) return
    const previousPrimaryPath = primaryEntry?.path
    const loaded = await loadDirectory(path)
    if (!loaded || !previousPrimaryPath) return
    const refreshedEntry = loaded.entries.find((entry) => entry.path === previousPrimaryPath)
    if (refreshedEntry) {
      setSelectedPaths(new Set([refreshedEntry.path]))
      setPrimaryEntry(refreshedEntry)
      setAnchorPath(refreshedEntry.path)
    }
  }, [loadDirectory, primaryEntry?.path])

  const handleSelect = useCallback(
    (entry: FileEntry, entries: FileEntry[], event: React.MouseEvent): void => {
      const result = updateSelection(
        entries.map((item) => item.path),
        selectedPaths,
        entry.path,
        anchorPath,
        { toggle: event.metaKey || event.ctrlKey, range: event.shiftKey }
      )
      setSelectedPaths(result.selectedPaths)
      setAnchorPath(result.anchorPath)
      setPrimaryEntry(entry)
    },
    [anchorPath, selectedPaths]
  )

  const openEntry = useCallback(
    async (entry: FileEntry): Promise<void> => {
      if (entry.kind === 'directory') {
        await navigateTo(entry.path)
        return
      }
      const message = await window.finder.openPath(entry.path)
      if (message) setError(message)
    },
    [navigateTo]
  )

  const toggleExpanded = useCallback(
    async (entry: FileEntry): Promise<void> => {
      if (entry.kind !== 'directory') return
      if (expandedPaths.has(entry.path)) {
        setExpandedPaths((current) => {
          const next = new Set(current)
          next.delete(entry.path)
          return next
        })
        return
      }

      setLoadingPaths((current) => new Set(current).add(entry.path))
      try {
        const childSnapshot = await window.finder.readDirectory(entry.path)
        setChildrenByPath((current) => new Map(current).set(entry.path, childSnapshot.entries))
        setExpandedPaths((current) => new Set(current).add(entry.path))
      } catch (expandError) {
        setError(getErrorMessage(expandError))
      } finally {
        setLoadingPaths((current) => {
          const next = new Set(current)
          next.delete(entry.path)
          return next
        })
      }
    },
    [expandedPaths]
  )

  const beginRename = useCallback((entry: FileEntry | null): void => {
    if (!entry) return
    setEditingEntry(entry)
    setEditingName(entry.name)
  }, [])

  const createFolder = useCallback(async (): Promise<void> => {
    if (!currentDirectory) return
    try {
      const path = await createUntitledDirectory(currentDirectory)
      const loaded = await loadDirectory(currentDirectory)
      const entry = loaded?.entries.find((item) => item.path === path)
      if (entry) {
        selectOnly(entry)
        beginRename(entry)
      }
    } catch (createError) {
      setError(getErrorMessage(createError))
    }
  }, [beginRename, currentDirectory, loadDirectory])

  const commitRename = useCallback(async (entry: FileEntry, name: string): Promise<void> => {
    const trimmedName = name.trim()
    setEditingEntry(null)
    if (!trimmedName || trimmedName === entry.name) return
    try {
      const path = await window.finder.renamePath(entry.path, trimmedName)
      const loaded = await loadDirectory(currentDirectory)
      const renamedEntry = loaded?.entries.find((item) => item.path === path)
      if (renamedEntry) selectOnly(renamedEntry)
    } catch (renameError) {
      setError(getErrorMessage(renameError))
    }
  }, [currentDirectory, loadDirectory])

  const renameSelected = useCallback((): void => {
    beginRename(primaryEntry)
  }, [beginRename, primaryEntry])

  const trashSelected = useCallback(async (): Promise<void> => {
    if (selectedPaths.size === 0) return
    const label = selectedPaths.size === 1 ? `“${primaryEntry?.name ?? 'item'}”` : `${selectedPaths.size} items`
    if (!window.confirm(`Move ${label} to the Trash?`)) return
    try {
      await Promise.all([...selectedPaths].map((path) => window.finder.moveToTrash(path)))
      await loadDirectory(currentDirectory)
    } catch (trashError) {
      setError(getErrorMessage(trashError))
    }
  }, [currentDirectory, loadDirectory, primaryEntry?.name, selectedPaths])

  const duplicateSelected = useCallback(async (): Promise<void> => {
    if (!primaryEntry) return
    try {
      const path = await window.finder.duplicatePath(primaryEntry.path)
      const loaded = await loadDirectory(currentDirectory)
      const entry = loaded?.entries.find((item) => item.path === path)
      if (entry) selectOnly(entry)
    } catch (duplicateError) {
      setError(getErrorMessage(duplicateError))
    }
  }, [currentDirectory, loadDirectory, primaryEntry])

  const compressSelected = useCallback(async (): Promise<void> => {
    if (!primaryEntry) return
    try {
      const path = await window.finder.compressPath(primaryEntry.path)
      const loaded = await loadDirectory(currentDirectory)
      const entry = loaded?.entries.find((item) => item.path === path)
      if (entry) selectOnly(entry)
    } catch (compressError) {
      setError(getErrorMessage(compressError))
    }
  }, [currentDirectory, loadDirectory, primaryEntry])

  const moveEntries = useCallback(
    async (paths: string[], targetDirectory: string): Promise<void> => {
      if (paths.includes(targetDirectory)) return
      try {
        await window.finder.movePaths(paths, targetDirectory)
        await refresh()
      } catch (moveError) {
        setError(getErrorMessage(moveError))
      }
    },
    [refresh]
  )

  const addFavoriteDirectories = useCallback(
    async (paths: string[], insertionIndex: number): Promise<void> => {
      const verifiedPaths = (
        await Promise.all(
          paths.map(async (path) => {
            try {
              return (await window.finder.readDirectory(path)).path
            } catch {
              return null
            }
          })
        )
      ).filter((path): path is string => path !== null)

      if (paths.length > 0 && verifiedPaths.length === 0) {
        setError('Only folders can be added to Favorites.')
        return
      }
      setFavorites((current) => addFavoritePaths(current, verifiedPaths, insertionIndex))
    },
    []
  )

  const reorderFavoriteItem = useCallback(
    (sourceId: string, targetId: string, position: FavoriteDropPosition): void => {
      setFavorites((current) => reorderFavorite(current, sourceId, targetId, position))
    },
    []
  )

  const moveFavoriteItemToEnd = useCallback((sourceId: string): void => {
    setFavorites((current) => moveFavoriteToEnd(current, sourceId))
  }, [])

  const setSortField = useCallback((field: SortField): void => {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'ascending' ? 'descending' : 'ascending'
    }))
  }, [])

  const openTerminal = useCallback(
    (entry = primaryEntry): void => {
      if (!currentDirectory) return
      setTerminalCwd(resolveTerminalCwd(currentDirectory, entry))
      setTerminalOpen(true)
    },
    [currentDirectory, primaryEntry]
  )

  const toggleTerminal = useCallback((): void => {
    if (terminalOpen) setTerminalOpen(false)
    else openTerminal()
  }, [openTerminal, terminalOpen])

  const showContextMenu = useCallback(
    (entry: FileEntry, event: React.MouseEvent): void => {
      event.preventDefault()
      if (!selectedPaths.has(entry.path)) selectOnly(entry)
      setContextMenu({ x: event.clientX, y: event.clientY, entry })
    },
    [selectedPaths]
  )

  const selectRelative = useCallback(
    (offset: -1 | 1, extend: boolean): void => {
      if (orderedEntries.length === 0) return
      const currentIndex = primaryEntry ? orderedEntries.findIndex((entry) => entry.path === primaryEntry.path) : -1
      const nextIndex = Math.max(0, Math.min(orderedEntries.length - 1, currentIndex + offset))
      const nextEntry = orderedEntries[nextIndex]
      if (!nextEntry) return
      const result = updateSelection(
        orderedEntries.map((entry) => entry.path),
        selectedPaths,
        nextEntry.path,
        anchorPath,
        { range: extend, toggle: false }
      )
      setSelectedPaths(result.selectedPaths)
      setAnchorPath(result.anchorPath)
      setPrimaryEntry(nextEntry)
      requestAnimationFrame(() => document.querySelector(`[data-entry-path="${CSS.escape(nextEntry.path)}"]`)?.scrollIntoView({ block: 'nearest' }))
    },
    [anchorPath, orderedEntries, primaryEntry, selectedPaths]
  )

  useEffect(() => {
    void window.finder
      .getInitialState()
      .then((initialState) => {
        let storedFavorites: string | null = null
        try {
          storedFavorites = window.localStorage.getItem(FAVORITES_STORAGE_KEY)
        } catch {
          // Storage may be unavailable in hardened renderer environments.
        }
        setFavorites(restoreFavorites(initialState.favorites, storedFavorites))
        favoritesReadyRef.current = true
        return navigateTo(initialState.homePath, 'replace')
      })
      .catch((initialError: unknown) => {
        setError(getErrorMessage(initialError))
        setLoading(false)
      })
  }, [navigateTo])

  useEffect(() => {
    if (!favoritesReadyRef.current) return
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites))
    } catch {
      // Favorites remain available for the current session when persistence fails.
    }
  }, [favorites])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      const editing = Boolean(target?.closest('input, textarea, .xterm'))
      if (event.metaKey && event.key === '1') {
        event.preventDefault(); setViewMode('grid')
      } else if (event.metaKey && event.key === '2') {
        event.preventDefault(); setViewMode('list')
      } else if (event.metaKey && event.key === '3') {
        event.preventDefault(); setViewMode('column')
      } else if (event.metaKey && event.key.toLowerCase() === 'f') {
        event.preventDefault(); searchRef.current?.focus()
      } else if (editing && event.key === 'Escape' && target === searchRef.current) {
        event.preventDefault(); changeQuery(''); target?.blur()
      } else if (editing) {
        return
      } else if (event.metaKey && event.altKey && event.key.toLowerCase() === 't') {
        event.preventDefault(); toggleTerminal()
      } else if (event.metaKey && event.shiftKey && event.key.toLowerCase() === 'n') {
        event.preventDefault(); void createFolder()
      } else if (event.metaKey && event.shiftKey && event.key === '.') {
        event.preventDefault(); toggleHidden()
      } else if (event.metaKey && event.key === '[') {
        event.preventDefault(); void navigateHistory(-1)
      } else if (event.metaKey && event.key === ']') {
        event.preventDefault(); void navigateHistory(1)
      } else if (event.metaKey && event.key === 'ArrowUp' && snapshot?.parentPath) {
        event.preventDefault(); void navigateTo(snapshot.parentPath)
      } else if (event.metaKey && event.key === 'ArrowDown' && primaryEntry) {
        event.preventDefault(); void openEntry(primaryEntry)
      } else if (event.metaKey && event.key.toLowerCase() === 'o' && primaryEntry) {
        event.preventDefault(); void openEntry(primaryEntry)
      } else if (event.metaKey && event.key.toLowerCase() === 'i' && primaryEntry) {
        event.preventDefault(); setInfoEntry(primaryEntry)
      } else if (event.metaKey && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        setSelectedPaths(new Set(orderedEntries.map((entry) => entry.path)))
        setPrimaryEntry(orderedEntries.at(0) ?? null)
      } else if (event.key === 'ArrowDown') {
        event.preventDefault(); selectRelative(1, event.shiftKey)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault(); selectRelative(-1, event.shiftKey)
      } else if (event.key === 'ArrowRight' && viewMode === 'list' && primaryEntry?.kind === 'directory') {
        event.preventDefault(); if (!expandedPaths.has(primaryEntry.path)) void toggleExpanded(primaryEntry)
      } else if (event.key === 'ArrowLeft' && viewMode === 'list' && primaryEntry?.kind === 'directory' && expandedPaths.has(primaryEntry.path)) {
        event.preventDefault(); void toggleExpanded(primaryEntry)
      } else if (event.key === 'Enter' && primaryEntry) {
        event.preventDefault(); void renameSelected()
      } else if (event.key === ' ' && primaryEntry) {
        event.preventDefault(); setQuickLookEntry((entry) => entry ? null : primaryEntry)
      } else if (event.key === 'F2' && primaryEntry) {
        event.preventDefault(); void renameSelected()
      } else if (event.metaKey && event.key === 'Backspace') {
        event.preventDefault(); void trashSelected()
      } else if (event.metaKey && event.key.toLowerCase() === 'd') {
        event.preventDefault(); void duplicateSelected()
      } else if (event.metaKey && event.altKey && event.key.toLowerCase() === 'c') {
        event.preventDefault(); void window.finder.copyText([...selectedPaths].join('\n'))
      } else if (event.key === 'Escape') {
        if (contextMenu) setContextMenu(null)
        else if (quickLookEntry) setQuickLookEntry(null)
        else if (infoEntry) setInfoEntry(null)
        else clearSelection()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    changeQuery, clearSelection, contextMenu, createFolder, duplicateSelected, expandedPaths, infoEntry,
    navigateHistory, navigateTo, openEntry, orderedEntries, primaryEntry, quickLookEntry, renameSelected,
    selectRelative, selectedPaths, snapshot?.parentPath, toggleExpanded, toggleHidden, toggleTerminal,
    trashSelected, viewMode
  ])

  const breadcrumbs = useMemo(() => buildBreadcrumbs(currentDirectory), [currentDirectory])
  const canGoBack = historyIndex > 0
  const canGoForward = historyIndex >= 0 && historyIndex < history.length - 1
  const sharedViewProps = {
    selectedPaths,
    editingPath: editingEntry?.path ?? null,
    editingName,
    onSelect: handleSelect,
    onOpen: openEntry,
    onContextMenu: showContextMenu,
    onMove: moveEntries,
    onEditingNameChange: setEditingName,
    onCommitRename: commitRename,
    onCancelRename: () => setEditingEntry(null)
  }

  return (
    <main className="app-shell">
      <header className="toolbar">
        <div className="traffic-light-space" />
        <button className="toolbar-button" onClick={() => setSidebarVisible((visible) => !visible)} title="Toggle sidebar">
          <SidebarIcon size={17} />
        </button>
        <div className="toolbar-group navigation-controls">
          <button className="toolbar-button" disabled={!canGoBack} onClick={() => void navigateHistory(-1)} title="Back"><ChevronLeft size={19} /></button>
          <button className="toolbar-button" disabled={!canGoForward} onClick={() => void navigateHistory(1)} title="Forward"><ChevronRight size={19} /></button>
        </div>
        <div className="toolbar-title" title={currentDirectory}><FolderOpen size={17} /><span>{currentDirectory ? getDisplayName(currentDirectory) : 'Shadow Finder'}</span></div>
        <div className="toolbar-spacer" />
        <div className="segmented-control" aria-label="View mode">
          <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} title="Icon view (⌘1)"><Grid2X2 size={15} /></button>
          <button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} title="List view (⌘2)"><List size={16} /></button>
          <button className={viewMode === 'column' ? 'active' : ''} onClick={() => setViewMode('column')} title="Column view (⌘3)"><Columns3 size={16} /></button>
        </div>
        <button className="toolbar-button" onClick={() => void createFolder()} title="New folder (⌘⇧N)"><Plus size={18} /></button>
        <button className="toolbar-button" onClick={() => void refresh()} title="Refresh"><RefreshCw size={15} /></button>
        <button className={`toolbar-button ${terminalOpen ? 'active' : ''}`} onClick={toggleTerminal} title="Terminal here (⌘⌥T)"><PanelBottom size={18} /></button>
        <button className={`toolbar-button ${showHidden ? 'active' : ''}`} onClick={toggleHidden} title="Toggle hidden files (⌘⇧.)"><MoreHorizontal size={19} /></button>
        <label className="search-field"><Search size={14} /><input ref={searchRef} value={query} onChange={(event) => changeQuery(event.target.value)} placeholder="Search" /></label>
      </header>

      <div className="workspace">
        {sidebarVisible && (
          <aside className="sidebar">
            <FavoritesSidebar
              favorites={favorites}
              currentDirectory={currentDirectory}
              onNavigate={(path) => void navigateTo(path)}
              onAddDirectories={addFavoriteDirectories}
              onReorder={reorderFavoriteItem}
              onMoveToEnd={moveFavoriteItemToEnd}
            />
            <div className="sidebar-section-label devices-label">Locations</div>
            <button className="sidebar-item" onClick={() => void navigateTo('/')}><HardDrive size={16} /><span>Macintosh HD</span></button>
          </aside>
        )}

        <section className="content-column">
          <nav className="path-bar" aria-label="Current path">
            {snapshot?.parentPath && <button className="path-up" onClick={() => void navigateTo(snapshot.parentPath!)} title="Enclosing folder"><ChevronUp size={14} /></button>}
            {breadcrumbs.map((crumb, index) => (
              <span className="breadcrumb-part" key={crumb.path}>{index > 0 && <ChevronRight size={12} />}<button onClick={() => void navigateTo(crumb.path)}>{crumb.label}</button></span>
            ))}
          </nav>

          {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => setError(null)}>Dismiss</button></div>}

          <div className={`file-browser ${loading ? 'loading' : ''}`} onClick={(event) => { if (event.target === event.currentTarget) clearSelection() }}>
            {snapshot && viewMode === 'list' && (
              <FinderListView entries={snapshot.entries} expandedPaths={expandedPaths} childrenByPath={childrenByPath} loadingPaths={loadingPaths} sort={sort} showHidden={showHidden} query={query} onSort={setSortField} onToggleExpanded={toggleExpanded} {...sharedViewProps} />
            )}
            {snapshot && viewMode === 'grid' && <FinderGridView entries={snapshot.entries} showHidden={showHidden} query={query} sort={sort} {...sharedViewProps} />}
            {snapshot && viewMode === 'column' && <FinderColumnView snapshot={snapshot} showHidden={showHidden} query={query} sort={sort} onPrimaryEntry={setPrimaryEntry} {...sharedViewProps} />}
            {!loading && visibleRootEntries.length === 0 && <div className="empty-state">{query ? 'No matching items.' : 'This folder is empty.'}</div>}
            {loading && <div className="loading-indicator">Loading…</div>}
          </div>

          <footer className="status-bar">
            <span>{selectedPaths.size > 0 ? `${selectedPaths.size} of ${visibleRootEntries.length} selected` : `${visibleRootEntries.length} items`}</span>
            <span>{showHidden ? 'Hidden files visible' : ''}</span>
          </footer>
          {terminalOpen && terminalCwd && <TerminalPanel cwd={terminalCwd} onClose={() => setTerminalOpen(false)} />}
        </section>
      </div>

      {contextMenu && <ContextMenu x={contextMenu.x} y={contextMenu.y} actions={buildContextActions(contextMenu.entry)} onClose={() => setContextMenu(null)} />}
      {quickLookEntry && <QuickLook entry={quickLookEntry} onClose={() => setQuickLookEntry(null)} onOpen={() => void openEntry(quickLookEntry)} />}
      {infoEntry && <FileInfoDialog entry={infoEntry} onClose={() => setInfoEntry(null)} />}
    </main>
  )

  function selectOnly(entry: FileEntry): void {
    setSelectedPaths(new Set([entry.path]))
    setPrimaryEntry(entry)
    setAnchorPath(entry.path)
  }

  function buildContextActions(entry: FileEntry): ContextMenuAction[] {
    return [
      { id: 'open', label: 'Open', shortcut: '⌘O', onSelect: () => void openEntry(entry) },
      { id: 'reveal', label: 'Show in Finder', onSelect: () => void window.finder.revealPath(entry.path) },
      { id: 'quick-look', label: 'Quick Look', shortcut: 'Space', separatorBefore: true, onSelect: () => setQuickLookEntry(entry) },
      { id: 'info', label: 'Get Info', shortcut: '⌘I', onSelect: () => setInfoEntry(entry) },
      { id: 'rename', label: 'Rename', separatorBefore: true, onSelect: () => void renameSelected() },
      { id: 'duplicate', label: 'Duplicate', shortcut: '⌘D', onSelect: () => void duplicateSelected() },
      { id: 'compress', label: `Compress “${entry.name}”`, onSelect: () => void compressSelected() },
      { id: 'copy-path', label: 'Copy as Pathname', shortcut: '⌘⌥C', separatorBefore: true, onSelect: () => void window.finder.copyText([...selectedPaths].join('\n')) },
      { id: 'terminal', label: 'New Terminal at Folder', disabled: entry.kind !== 'directory', onSelect: () => openTerminal(entry) },
      { id: 'trash', label: 'Move to Trash', shortcut: '⌘⌫', danger: true, separatorBefore: true, onSelect: () => void trashSelected() }
    ]
  }
}

async function createUntitledDirectory(parentPath: string): Promise<string> {
  for (let index = 1; index < 10_000; index += 1) {
    const name = index === 1 ? 'untitled folder' : `untitled folder ${index}`
    try {
      return await window.finder.createDirectory(parentPath, name)
    } catch (error) {
      if (!/EEXIST|already exists/i.test(getErrorMessage(error))) throw error
    }
  }
  throw new Error('Unable to choose an available folder name')
}

function buildBreadcrumbs(path: string): Breadcrumb[] {
  if (!path) return []
  const parts = path.split('/').filter(Boolean)
  return [{ label: 'Macintosh HD', path: '/' }, ...parts.map((part, index) => ({ label: part, path: `/${parts.slice(0, index + 1).join('/')}` }))]
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
