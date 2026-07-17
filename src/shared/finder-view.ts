import type { FileEntry } from './contracts'

export type SortField = 'name' | 'modifiedAt' | 'size' | 'kind'

export interface SortDescriptor {
  field: SortField
  direction: 'ascending' | 'descending'
}

export interface TreeRow {
  entry: FileEntry
  depth: number
}

export interface SelectionModifiers {
  toggle: boolean
  range: boolean
}

export interface SelectionResult {
  selectedPaths: Set<string>
  anchorPath: string
  primaryPath: string
}

export function sortEntries(entries: readonly FileEntry[], descriptor: SortDescriptor): FileEntry[] {
  const direction = descriptor.direction === 'ascending' ? 1 : -1
  return [...entries].sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'directory' ? -1 : 1
    let comparison = 0
    switch (descriptor.field) {
      case 'modifiedAt':
        comparison = left.modifiedAt - right.modifiedAt
        break
      case 'size':
        comparison = left.size - right.size
        break
      case 'kind':
        comparison = getKindSortValue(left).localeCompare(getKindSortValue(right))
        break
      case 'name':
        comparison = left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' })
        break
    }
    if (comparison === 0 && descriptor.field !== 'name') {
      comparison = left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' })
    }
    return comparison * direction
  })
}

export function filterEntries(entries: readonly FileEntry[], showHidden: boolean, query: string): FileEntry[] {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  return entries.filter(
    (entry) =>
      (showHidden || !entry.isHidden) &&
      (normalizedQuery.length === 0 || entry.name.toLocaleLowerCase().includes(normalizedQuery))
  )
}

export function buildTreeRows(
  rootEntries: readonly FileEntry[],
  expandedPaths: ReadonlySet<string>,
  childrenByPath: ReadonlyMap<string, readonly FileEntry[]>,
  sort: SortDescriptor,
  showHidden: boolean,
  query: string
): TreeRow[] {
  const rows: TreeRow[] = []
  const visit = (entries: readonly FileEntry[], depth: number): void => {
    for (const entry of sortEntries(filterEntries(entries, showHidden, query), sort)) {
      rows.push({ entry, depth })
      const children = childrenByPath.get(entry.path)
      if (entry.kind === 'directory' && expandedPaths.has(entry.path) && children) visit(children, depth + 1)
    }
  }
  visit(rootEntries, 0)
  return rows
}

export function updateSelection(
  orderedPaths: readonly string[],
  currentSelection: ReadonlySet<string>,
  targetPath: string,
  anchorPath: string | null,
  modifiers: SelectionModifiers
): SelectionResult {
  if (modifiers.range && anchorPath) {
    const anchorIndex = orderedPaths.indexOf(anchorPath)
    const targetIndex = orderedPaths.indexOf(targetPath)
    if (anchorIndex >= 0 && targetIndex >= 0) {
      const start = Math.min(anchorIndex, targetIndex)
      const end = Math.max(anchorIndex, targetIndex)
      return {
        selectedPaths: new Set(orderedPaths.slice(start, end + 1)),
        anchorPath,
        primaryPath: targetPath
      }
    }
  }

  if (modifiers.toggle) {
    const selectedPaths = new Set(currentSelection)
    if (selectedPaths.has(targetPath)) selectedPaths.delete(targetPath)
    else selectedPaths.add(targetPath)
    return { selectedPaths, anchorPath: targetPath, primaryPath: targetPath }
  }

  return { selectedPaths: new Set([targetPath]), anchorPath: targetPath, primaryPath: targetPath }
}

function getKindSortValue(entry: FileEntry): string {
  if (entry.kind === 'directory') return '0-folder'
  return `1-${entry.extension || 'document'}`
}
