import { describe, expect, it } from 'vitest'
import type { FileEntry } from '../src/shared/contracts'
import { buildTreeRows, sortEntries, updateSelection } from '../src/shared/finder-view'

function entry(name: string, kind: FileEntry['kind'] = 'file', parent = '/root'): FileEntry {
  return {
    name,
    path: `${parent}/${name}`,
    kind,
    size: name.length,
    modifiedAt: name.length,
    isHidden: name.startsWith('.'),
    isSymbolicLink: false,
    extension: kind === 'file' ? name.split('.').at(-1) ?? '' : ''
  }
}

describe('finder view model', () => {
  it('flattens expanded directories at the correct depth', () => {
    const folder = entry('folder', 'directory')
    const child = entry('child.txt', 'file', folder.path)
    const rows = buildTreeRows(
      [entry('readme.md'), folder],
      new Set([folder.path]),
      new Map([[folder.path, [child]]]),
      { field: 'name', direction: 'ascending' },
      false,
      ''
    )
    expect(rows.map(({ entry: item, depth }) => [item.name, depth])).toEqual([
      ['folder', 0],
      ['child.txt', 1],
      ['readme.md', 0]
    ])
  })

  it('sorts directories before files and supports descending values', () => {
    expect(
      sortEntries([entry('small'), entry('folder', 'directory'), entry('long-file')], {
        field: 'size',
        direction: 'descending'
      }).map((item) => item.name)
    ).toEqual(['folder', 'long-file', 'small'])
  })

  it('supports range and command-toggle selection', () => {
    const ordered = ['/a', '/b', '/c', '/d']
    const range = updateSelection(ordered, new Set(['/b']), '/d', '/b', { range: true, toggle: false })
    expect([...range.selectedPaths]).toEqual(['/b', '/c', '/d'])

    const toggled = updateSelection(ordered, range.selectedPaths, '/c', range.anchorPath, {
      range: false,
      toggle: true
    })
    expect([...toggled.selectedPaths]).toEqual(['/b', '/d'])
  })
})
