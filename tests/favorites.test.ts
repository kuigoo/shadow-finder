import { describe, expect, it } from 'vitest'
import type { FavoriteLocation } from '../src/shared/contracts'
import {
  addFavoritePaths,
  moveFavoriteToEnd,
  reorderFavorite,
  restoreFavorites
} from '../src/shared/favorites'

const defaults: FavoriteLocation[] = [
  { id: 'home', label: 'kuigoo', path: '/Users/kuigoo', icon: 'home' },
  { id: 'desktop', label: 'Desktop', path: '/Users/kuigoo/Desktop', icon: 'desktop' }
]

describe('favorites', () => {
  it('restores persisted order and preserves newly introduced defaults', () => {
    const serialized = JSON.stringify([
      defaults[1],
      { id: 'folder:/tmp/project', label: 'project', path: '/tmp/project', icon: 'folder' }
    ])

    expect(restoreFavorites(defaults, serialized).map((favorite) => favorite.id)).toEqual([
      'desktop',
      'folder:/tmp/project',
      'home'
    ])
    expect(restoreFavorites(defaults, '{invalid')).toEqual(defaults)
  })

  it('adds directory paths at a requested position without duplicates', () => {
    const next = addFavoritePaths(defaults, ['/tmp/project/', '/Users/kuigoo'], 1)
    expect(next.map((favorite) => favorite.path)).toEqual([
      '/Users/kuigoo',
      '/tmp/project',
      '/Users/kuigoo/Desktop'
    ])
    expect(next[1]).toMatchObject({ label: 'project', icon: 'folder' })
  })

  it('reorders favorites before, after, and at the end', () => {
    expect(reorderFavorite(defaults, 'desktop', 'home', 'before').map((favorite) => favorite.id)).toEqual([
      'desktop',
      'home'
    ])
    expect(reorderFavorite(defaults, 'home', 'desktop', 'after').map((favorite) => favorite.id)).toEqual([
      'desktop',
      'home'
    ])
    expect(moveFavoriteToEnd(defaults, 'home').map((favorite) => favorite.id)).toEqual([
      'desktop',
      'home'
    ])
  })
})
