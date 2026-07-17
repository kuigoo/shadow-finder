import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { DirectorySnapshot, FileEntry } from '@shared/contracts'
import { DIRECTORY_TEXT_DRAG_TYPE, FAVORITE_PATHS_DRAG_TYPE } from '@shared/favorites'
import {
  buildTreeRows,
  filterEntries,
  sortEntries,
  type SortDescriptor,
  type SortField,
  type TreeRow
} from '@shared/finder-view'
import { formatFileSize } from '@shared/path-selection'
import { FileIcon } from './FileIcon'

export interface EntryInteractionProps {
  selectedPaths: ReadonlySet<string>
  editingPath: string | null
  editingName: string
  onSelect: (entry: FileEntry, orderedEntries: FileEntry[], event: React.MouseEvent) => void
  onOpen: (entry: FileEntry) => Promise<void>
  onContextMenu: (entry: FileEntry, event: React.MouseEvent) => void
  onMove: (paths: string[], targetDirectory: string) => Promise<void>
  onEditingNameChange: (name: string) => void
  onCommitRename: (entry: FileEntry, name: string) => Promise<void>
  onCancelRename: () => void
}

interface ListViewProps extends EntryInteractionProps {
  entries: FileEntry[]
  expandedPaths: ReadonlySet<string>
  childrenByPath: ReadonlyMap<string, readonly FileEntry[]>
  loadingPaths: ReadonlySet<string>
  sort: SortDescriptor
  showHidden: boolean
  query: string
  onSort: (field: SortField) => void
  onToggleExpanded: (entry: FileEntry) => Promise<void>
}

export function FinderListView(props: ListViewProps): React.JSX.Element {
  const rows = useMemo(
    () =>
      buildTreeRows(
        props.entries,
        props.expandedPaths,
        props.childrenByPath,
        props.sort,
        props.showHidden,
        props.query
      ),
    [props.childrenByPath, props.entries, props.expandedPaths, props.query, props.showHidden, props.sort]
  )
  const orderedEntries = rows.map((row) => row.entry)

  return (
    <div className="file-list" role="listbox" aria-label="Files" aria-multiselectable="true">
      <div className="file-list-header">
        <SortHeader label="Name" field="name" sort={props.sort} onSort={props.onSort} />
        <SortHeader label="Date Modified" field="modifiedAt" sort={props.sort} onSort={props.onSort} />
        <SortHeader label="Size" field="size" sort={props.sort} onSort={props.onSort} />
        <SortHeader label="Kind" field="kind" sort={props.sort} onSort={props.onSort} />
      </div>
      {rows.map((row) => (
        <ListRow key={row.entry.path} row={row} orderedEntries={orderedEntries} {...props} />
      ))}
    </div>
  )
}

interface ListRowProps extends ListViewProps {
  row: TreeRow
  orderedEntries: FileEntry[]
}

function ListRow({ row, orderedEntries, ...props }: ListRowProps): React.JSX.Element {
  const { entry, depth } = row
  const [dragOver, setDragOver] = useState(false)
  const expanded = props.expandedPaths.has(entry.path)
  const loading = props.loadingPaths.has(entry.path)

  return (
    <div
      data-entry-path={entry.path}
      className={`file-row ${props.selectedPaths.has(entry.path) ? 'selected' : ''} ${dragOver ? 'drag-over' : ''}`}
      role="option"
      aria-selected={props.selectedPaths.has(entry.path)}
      draggable
      onClick={(event) => props.onSelect(entry, orderedEntries, event)}
      onDoubleClick={() => void props.onOpen(entry)}
      onContextMenu={(event) => props.onContextMenu(entry, event)}
      onDragStart={(event) => setDragPayload(event, entry, props.selectedPaths, orderedEntries)}
      onDragOver={(event) => {
        if (entry.kind !== 'directory') return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        setDragOver(false)
        if (entry.kind !== 'directory') return
        const paths = getDragPayload(event)
        if (paths.length > 0) void props.onMove(paths, entry.path)
      }}
    >
      <span className="file-name-cell" style={{ paddingLeft: 7 + depth * 16 }}>
        {entry.kind === 'directory' ? (
          <button
            className={`disclosure-button ${expanded ? 'expanded' : ''}`}
            disabled={loading}
            aria-busy={loading}
            onClick={(event) => {
              event.stopPropagation()
              void props.onToggleExpanded(entry)
            }}
            aria-label={expanded ? `Collapse ${entry.name}` : `Expand ${entry.name}`}
          >
            <ChevronRight size={12} />
          </button>
        ) : (
          <span className="disclosure-spacer" />
        )}
        <FileIcon entry={entry} />
        <EntryNameEditor entry={entry} interaction={props} />
      </span>
      <span>{formatDate(entry.modifiedAt)}</span>
      <span>{entry.kind === 'directory' ? '—' : formatFileSize(entry.size)}</span>
      <span>{getKindLabel(entry)}</span>
    </div>
  )
}

interface GridViewProps extends EntryInteractionProps {
  entries: FileEntry[]
  showHidden: boolean
  query: string
  sort: SortDescriptor
}

export function FinderGridView(props: GridViewProps): React.JSX.Element {
  const entries = useMemo(
    () => sortEntries(filterEntries(props.entries, props.showHidden, props.query), props.sort),
    [props.entries, props.query, props.showHidden, props.sort]
  )
  return (
    <div className="file-grid" role="listbox" aria-label="Files" aria-multiselectable="true">
      {entries.map((entry) => (
        <div
          key={entry.path}
          data-entry-path={entry.path}
          className={`file-tile ${props.selectedPaths.has(entry.path) ? 'selected' : ''}`}
          onClick={(event) => props.onSelect(entry, entries, event)}
          onDoubleClick={() => void props.onOpen(entry)}
          onContextMenu={(event) => props.onContextMenu(entry, event)}
          draggable
          onDragStart={(event) => setDragPayload(event, entry, props.selectedPaths, entries)}
          onDragOver={(event) => {
            if (entry.kind === 'directory') event.preventDefault()
          }}
          onDrop={(event) => {
            if (entry.kind !== 'directory') return
            const paths = getDragPayload(event)
            if (paths.length > 0) void props.onMove(paths, entry.path)
          }}
          role="option"
          aria-selected={props.selectedPaths.has(entry.path)}
        >
          <FileIcon entry={entry} size={52} native />
          <EntryNameEditor entry={entry} interaction={props} />
          {entry.kind === 'file' && <small>{formatFileSize(entry.size)}</small>}
        </div>
      ))}
    </div>
  )
}

interface ColumnViewProps extends EntryInteractionProps {
  snapshot: DirectorySnapshot
  showHidden: boolean
  query: string
  sort: SortDescriptor
  onPrimaryEntry: (entry: FileEntry) => void
}

export function FinderColumnView(props: ColumnViewProps): React.JSX.Element {
  const [columns, setColumns] = useState<DirectorySnapshot[]>([props.snapshot])
  const [selectedByColumn, setSelectedByColumn] = useState<string[]>([])
  const requestRef = useRef(0)

  useEffect(() => {
    setColumns([props.snapshot])
    setSelectedByColumn([])
  }, [props.snapshot])

  const selectInColumn = async (
    entry: FileEntry,
    columnIndex: number,
    entries: FileEntry[],
    event: React.MouseEvent
  ): Promise<void> => {
    props.onSelect(entry, entries, event)
    props.onPrimaryEntry(entry)
    setSelectedByColumn((current) => [...current.slice(0, columnIndex), entry.path])
    if (entry.kind !== 'directory') {
      setColumns((current) => current.slice(0, columnIndex + 1))
      return
    }
    const requestId = ++requestRef.current
    try {
      const child = await window.finder.readDirectory(entry.path)
      if (requestId !== requestRef.current) return
      setColumns((current) => [...current.slice(0, columnIndex + 1), child])
    } catch {
      setColumns((current) => current.slice(0, columnIndex + 1))
    }
  }

  return (
    <div className="column-view" role="listbox" aria-label="Column view">
      {columns.map((column, columnIndex) => {
        const entries = sortEntries(filterEntries(column.entries, props.showHidden, props.query), props.sort)
        return (
          <div className="finder-column" key={`${column.path}:${columnIndex}`}>
            {entries.map((entry) => (
              <div
                key={entry.path}
                data-entry-path={entry.path}
                className={`column-row ${selectedByColumn[columnIndex] === entry.path ? 'selected' : ''}`}
                onClick={(event) => void selectInColumn(entry, columnIndex, entries, event)}
                onDoubleClick={() => void props.onOpen(entry)}
                onContextMenu={(event) => props.onContextMenu(entry, event)}
                draggable
                onDragStart={(event) => setDragPayload(event, entry, props.selectedPaths, entries)}
                onDragOver={(event) => {
                  if (entry.kind === 'directory') event.preventDefault()
                }}
                onDrop={(event) => {
                  if (entry.kind !== 'directory') return
                  const paths = getDragPayload(event)
                  if (paths.length > 0) void props.onMove(paths, entry.path)
                }}
              >
                <FileIcon entry={entry} size={18} />
                <EntryNameEditor entry={entry} interaction={props} />
                {entry.kind === 'directory' && <ChevronRight size={13} />}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function EntryNameEditor({
  entry,
  interaction
}: {
  entry: FileEntry
  interaction: EntryInteractionProps
}): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelledRef = useRef(false)
  const editing = interaction.editingPath === entry.path

  useEffect(() => {
    if (!editing) return
    cancelledRef.current = false
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  if (!editing) return <span>{entry.name}</span>

  return (
    <input
      ref={inputRef}
      className="inline-name-editor"
      aria-label={`Rename ${entry.name}`}
      value={interaction.editingName}
      onChange={(event) => interaction.onEditingNameChange(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={() => {
        if (!cancelledRef.current) void interaction.onCommitRename(entry, interaction.editingName)
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          cancelledRef.current = true
          interaction.onCancelRename()
        }
      }}
    />
  )
}

function SortHeader({
  label,
  field,
  sort,
  onSort
}: {
  label: string
  field: SortField
  sort: SortDescriptor
  onSort: (field: SortField) => void
}): React.JSX.Element {
  return (
    <button onClick={() => onSort(field)}>
      <span>{label}</span>
      {sort.field === field && <span className="sort-indicator">{sort.direction === 'ascending' ? '▴' : '▾'}</span>}
    </button>
  )
}

function setDragPayload(
  event: React.DragEvent,
  entry: FileEntry,
  selectedPaths: ReadonlySet<string>,
  availableEntries: readonly FileEntry[]
): void {
  const paths = selectedPaths.has(entry.path) ? [...selectedPaths] : [entry.path]
  event.dataTransfer.setData('application/x-shadow-finder-paths', JSON.stringify(paths))
  const favoritePaths = selectedPaths.has(entry.path)
    ? availableEntries
        .filter((candidate) => candidate.kind === 'directory' && selectedPaths.has(candidate.path))
        .map((candidate) => candidate.path)
    : entry.kind === 'directory' ? [entry.path] : []
  if (favoritePaths.length > 0) {
    event.dataTransfer.setData(FAVORITE_PATHS_DRAG_TYPE, JSON.stringify(favoritePaths))
    event.dataTransfer.setData(DIRECTORY_TEXT_DRAG_TYPE, favoritePaths.join('\n'))
  }
  event.dataTransfer.effectAllowed = favoritePaths.length > 0 ? 'all' : 'move'
}

function getDragPayload(event: React.DragEvent): string[] {
  event.preventDefault()
  try {
    const value: unknown = JSON.parse(event.dataTransfer.getData('application/x-shadow-finder-paths'))
    return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : []
  } catch {
    return []
  }
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
}

function getKindLabel(entry: FileEntry): string {
  if (entry.kind === 'directory') return entry.isSymbolicLink ? 'Alias folder' : 'Folder'
  if (!entry.extension) return entry.isSymbolicLink ? 'Alias' : 'Document'
  return `${entry.extension.toUpperCase()} document`
}
