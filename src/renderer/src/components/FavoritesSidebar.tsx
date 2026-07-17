import { useState } from 'react'
import { Download, FileText, Folder, Home, Monitor } from 'lucide-react'
import type { FavoriteLocation } from '@shared/contracts'
import {
  DIRECTORY_TEXT_DRAG_TYPE,
  FAVORITE_ITEM_DRAG_TYPE,
  FAVORITE_PATHS_DRAG_TYPE,
  type FavoriteDropPosition
} from '@shared/favorites'

interface FavoritesSidebarProps {
  favorites: FavoriteLocation[]
  currentDirectory: string
  onNavigate: (path: string) => void
  onAddDirectories: (paths: string[], insertionIndex: number) => Promise<void>
  onReorder: (sourceId: string, targetId: string, position: FavoriteDropPosition) => void
  onMoveToEnd: (sourceId: string) => void
}

interface DropTarget {
  id: string
  position: FavoriteDropPosition
}

export function FavoritesSidebar(props: FavoritesSidebarProps): React.JSX.Element {
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [sectionDragOver, setSectionDragOver] = useState(false)

  const clearDragState = (): void => {
    setDropTarget(null)
    setSectionDragOver(false)
  }

  return (
    <section
      className={`favorites-section ${sectionDragOver ? 'drop-target' : ''}`}
      onDragOver={(event) => {
        if (!hasSupportedDragType(event.dataTransfer)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = hasDragType(event.dataTransfer, FAVORITE_ITEM_DRAG_TYPE)
          ? 'move'
          : 'link'
        setSectionDragOver(true)
        setDropTarget(null)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSectionDragOver(false)
      }}
      onDrop={(event) => {
        if (!hasSupportedDragType(event.dataTransfer)) return
        event.preventDefault()
        const sourceId = event.dataTransfer.getData(FAVORITE_ITEM_DRAG_TYPE)
        if (sourceId) props.onMoveToEnd(sourceId)
        else void props.onAddDirectories(readDraggedPaths(event.dataTransfer), props.favorites.length)
        clearDragState()
      }}
    >
      <div className="sidebar-section-label">Favorites</div>
      <div className="favorites-list">
        {props.favorites.map((favorite, index) => {
          const target = dropTarget?.id === favorite.id ? dropTarget.position : null
          return (
            <button
              key={favorite.id}
              className={`sidebar-item favorite-item ${favorite.path === props.currentDirectory ? 'active' : ''} ${target ? `favorite-drop-${target}` : ''}`}
              draggable
              title={favorite.path}
              onClick={() => props.onNavigate(favorite.path)}
              onDragStart={(event) => {
                event.dataTransfer.setData(FAVORITE_ITEM_DRAG_TYPE, favorite.id)
                event.dataTransfer.effectAllowed = 'move'
                setSectionDragOver(false)
              }}
              onDragEnd={clearDragState}
              onDragOver={(event) => {
                if (!hasSupportedDragType(event.dataTransfer)) return
                event.preventDefault()
                event.stopPropagation()
                const position = getDropPosition(event)
                event.dataTransfer.dropEffect = hasDragType(event.dataTransfer, FAVORITE_ITEM_DRAG_TYPE)
                  ? 'move'
                  : 'link'
                setSectionDragOver(false)
                setDropTarget({ id: favorite.id, position })
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null)
              }}
              onDrop={(event) => {
                if (!hasSupportedDragType(event.dataTransfer)) return
                event.preventDefault()
                event.stopPropagation()
                const position = getDropPosition(event)
                const sourceId = event.dataTransfer.getData(FAVORITE_ITEM_DRAG_TYPE)
                if (sourceId) props.onReorder(sourceId, favorite.id, position)
                else {
                  const insertionIndex = position === 'after' ? index + 1 : index
                  void props.onAddDirectories(readDraggedPaths(event.dataTransfer), insertionIndex)
                }
                clearDragState()
              }}
            >
              <FavoriteIcon favorite={favorite} />
              <span>{favorite.label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function FavoriteIcon({ favorite }: { favorite: FavoriteLocation }): React.JSX.Element {
  switch (favorite.icon) {
    case 'desktop': return <Monitor size={16} />
    case 'documents': return <FileText size={16} />
    case 'downloads': return <Download size={16} />
    case 'folder': return <Folder size={16} />
    case 'home': return <Home size={16} />
  }
}

function getDropPosition(event: React.DragEvent<HTMLElement>): FavoriteDropPosition {
  const bounds = event.currentTarget.getBoundingClientRect()
  return event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after'
}

function hasSupportedDragType(dataTransfer: DataTransfer): boolean {
  return (
    hasDragType(dataTransfer, FAVORITE_ITEM_DRAG_TYPE) ||
    hasDragType(dataTransfer, FAVORITE_PATHS_DRAG_TYPE) ||
    hasDragType(dataTransfer, DIRECTORY_TEXT_DRAG_TYPE)
  )
}

function hasDragType(dataTransfer: DataTransfer, type: string): boolean {
  return Array.from(dataTransfer.types).includes(type)
}

function readDraggedPaths(dataTransfer: DataTransfer): string[] {
  try {
    const serialized = dataTransfer.getData(FAVORITE_PATHS_DRAG_TYPE)
    if (serialized) {
      const value: unknown = JSON.parse(serialized)
      if (Array.isArray(value) && value.every((path) => typeof path === 'string')) return value
    }
  } catch {
    // Fall through to the text representation used by native drag bridges.
  }
  return dataTransfer
    .getData(DIRECTORY_TEXT_DRAG_TYPE)
    .split('\n')
    .map((path) => path.trim())
    .filter((path) => path.startsWith('/'))
}
