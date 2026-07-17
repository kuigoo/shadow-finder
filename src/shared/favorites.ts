import type { FavoriteLocation } from './contracts'

export const FAVORITES_STORAGE_KEY = 'shadow-finder:favorites:v1'
export const FAVORITE_ITEM_DRAG_TYPE = 'application/x-shadow-finder-favorite-id'
export const FAVORITE_PATHS_DRAG_TYPE = 'application/x-shadow-finder-favorite-paths'
export const DIRECTORY_TEXT_DRAG_TYPE = 'text/plain'

export type FavoriteDropPosition = 'before' | 'after'

const favoriteIcons = new Set<FavoriteLocation['icon']>([
  'home',
  'desktop',
  'documents',
  'downloads',
  'folder'
])

export function restoreFavorites(
  defaults: readonly FavoriteLocation[],
  serialized: string | null
): FavoriteLocation[] {
  if (!serialized) return [...defaults]
  try {
    const value: unknown = JSON.parse(serialized)
    if (!Array.isArray(value)) return [...defaults]
    const restored = value.filter(isFavoriteLocation)
    const knownPaths = new Set(restored.map((favorite) => favorite.path))
    for (const favorite of defaults) {
      if (!knownPaths.has(favorite.path)) restored.push(favorite)
    }
    return deduplicateFavorites(restored)
  } catch {
    return [...defaults]
  }
}

export function addFavoritePaths(
  favorites: readonly FavoriteLocation[],
  paths: readonly string[],
  insertionIndex = favorites.length
): FavoriteLocation[] {
  const next = [...favorites]
  const knownPaths = new Set(next.map((favorite) => favorite.path))
  let index = Math.max(0, Math.min(insertionIndex, next.length))
  let changed = false

  for (const rawPath of paths) {
    const path = normalizePath(rawPath)
    if (!path || knownPaths.has(path)) continue
    next.splice(index, 0, {
      id: `folder:${path}`,
      label: getPathLabel(path),
      path,
      icon: 'folder'
    })
    knownPaths.add(path)
    index += 1
    changed = true
  }

  return changed ? next : [...favorites]
}

export function reorderFavorite(
  favorites: readonly FavoriteLocation[],
  sourceId: string,
  targetId: string,
  position: FavoriteDropPosition
): FavoriteLocation[] {
  if (sourceId === targetId) return [...favorites]
  const source = favorites.find((favorite) => favorite.id === sourceId)
  if (!source || !favorites.some((favorite) => favorite.id === targetId)) return [...favorites]

  const next = favorites.filter((favorite) => favorite.id !== sourceId)
  const targetIndex = next.findIndex((favorite) => favorite.id === targetId)
  const insertionIndex = position === 'after' ? targetIndex + 1 : targetIndex
  next.splice(insertionIndex, 0, source)
  return next
}

export function moveFavoriteToEnd(
  favorites: readonly FavoriteLocation[],
  sourceId: string
): FavoriteLocation[] {
  const source = favorites.find((favorite) => favorite.id === sourceId)
  if (!source) return [...favorites]
  return [...favorites.filter((favorite) => favorite.id !== sourceId), source]
}

function deduplicateFavorites(favorites: readonly FavoriteLocation[]): FavoriteLocation[] {
  const paths = new Set<string>()
  return favorites.filter((favorite) => {
    if (paths.has(favorite.path)) return false
    paths.add(favorite.path)
    return true
  })
}

function isFavoriteLocation(value: unknown): value is FavoriteLocation {
  if (!value || typeof value !== 'object') return false
  const favorite = value as Partial<FavoriteLocation>
  return (
    typeof favorite.id === 'string' &&
    favorite.id.length > 0 &&
    typeof favorite.label === 'string' &&
    favorite.label.length > 0 &&
    typeof favorite.path === 'string' &&
    favorite.path.startsWith('/') &&
    favoriteIcons.has(favorite.icon as FavoriteLocation['icon'])
  )
}

function normalizePath(path: string): string {
  if (!path.startsWith('/')) return ''
  return path.replace(/\/+$/, '') || '/'
}

function getPathLabel(path: string): string {
  if (path === '/') return 'Macintosh HD'
  return path.split('/').filter(Boolean).at(-1) ?? path
}
