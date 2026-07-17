// @vitest-environment jsdom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import type { FileEntry } from '../src/shared/contracts'
import { FinderListView } from '../src/renderer/src/components/FinderViews'

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const directory: FileEntry = {
  name: 'Code',
  path: '/Users/kuigoo/Code',
  kind: 'directory',
  size: 0,
  modifiedAt: 0,
  isHidden: false,
  isSymbolicLink: false,
  extension: ''
}

const roots: ReturnType<typeof createRoot>[] = []

afterEach(async () => {
  await act(async () => {
    for (const root of roots.splice(0)) root.unmount()
  })
  document.body.replaceChildren()
})

describe('FinderListView', () => {
  it('keeps the disclosure arrow mounted while loading and expanding', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    roots.push(root)

    await renderList(root, false, true)
    const arrowBefore = container.querySelector('.disclosure-button svg')
    expect(arrowBefore).not.toBeNull()

    await renderList(root, true, false)
    const arrowAfter = container.querySelector('.disclosure-button svg')
    expect(arrowAfter).toBe(arrowBefore)
    expect(container.querySelector('.disclosure-button')?.classList.contains('expanded')).toBe(true)
  })
})

async function renderList(
  root: ReturnType<typeof createRoot>,
  expanded: boolean,
  loading: boolean
): Promise<void> {
  await act(async () => {
    root.render(
      <FinderListView
        entries={[directory]}
        expandedPaths={expanded ? new Set([directory.path]) : new Set()}
        childrenByPath={new Map([[directory.path, []]])}
        loadingPaths={loading ? new Set([directory.path]) : new Set()}
        sort={{ field: 'name', direction: 'ascending' }}
        showHidden={false}
        query=""
        selectedPaths={new Set()}
        editingPath={null}
        editingName=""
        onSort={() => undefined}
        onToggleExpanded={async () => undefined}
        onSelect={() => undefined}
        onOpen={async () => undefined}
        onContextMenu={() => undefined}
        onMove={async () => undefined}
        onEditingNameChange={() => undefined}
        onCommitRename={async () => undefined}
        onCancelRename={() => undefined}
      />
    )
  })
}
