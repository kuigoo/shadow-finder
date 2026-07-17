import { describe, expect, it } from 'vitest'
import type { FileEntry } from '../src/shared/contracts'
import { formatFileSize, getDisplayName, resolveTerminalCwd } from '../src/shared/path-selection'

function entry(overrides: Partial<FileEntry>): FileEntry {
  return {
    name: 'item',
    path: '/workspace/item',
    kind: 'file',
    size: 10,
    modifiedAt: 0,
    isHidden: false,
    isSymbolicLink: false,
    extension: '',
    ...overrides
  }
}

describe('resolveTerminalCwd', () => {
  it('uses the selected directory', () => {
    expect(resolveTerminalCwd('/workspace', entry({ kind: 'directory', path: '/workspace/project' }))).toBe(
      '/workspace/project'
    )
  })

  it('uses the current directory when a file is selected', () => {
    expect(resolveTerminalCwd('/workspace', entry({ kind: 'file', path: '/workspace/readme.md' }))).toBe('/workspace')
  })

  it('uses the current directory when nothing is selected', () => {
    expect(resolveTerminalCwd('/workspace', null)).toBe('/workspace')
  })
})

describe('path display helpers', () => {
  it('formats root and nested directory names', () => {
    expect(getDisplayName('/')).toBe('Macintosh HD')
    expect(getDisplayName('/Users/shikui/Projects')).toBe('Projects')
  })

  it('formats file sizes without noisy precision', () => {
    expect(formatFileSize(0)).toBe('—')
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(12 * 1024)).toBe('12 KB')
  })
})
