// @vitest-environment jsdom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FavoriteLocation } from '../src/shared/contracts'
import { FAVORITE_PATHS_DRAG_TYPE } from '../src/shared/favorites'
import { FavoritesSidebar } from '../src/renderer/src/components/FavoritesSidebar'

const favorites: FavoriteLocation[] = [
  { id: 'home', label: 'kuigoo', path: '/Users/kuigoo', icon: 'home' },
  { id: 'desktop', label: 'Desktop', path: '/Users/kuigoo/Desktop', icon: 'desktop' }
]

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const roots: ReturnType<typeof createRoot>[] = []

afterEach(async () => {
  await act(async () => {
    for (const root of roots.splice(0)) root.unmount()
  })
  document.body.replaceChildren()
})

describe('FavoritesSidebar', () => {
  it('accepts directory drops and favorite reordering', async () => {
    const onAddDirectories = vi.fn(async () => undefined)
    const onReorder = vi.fn()
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    roots.push(root)

    await act(async () => {
      root.render(
        <FavoritesSidebar
          favorites={favorites}
          currentDirectory="/Users/kuigoo"
          onNavigate={() => undefined}
          onAddDirectories={onAddDirectories}
          onReorder={onReorder}
          onMoveToEnd={() => undefined}
        />
      )
    })

    const section = container.querySelector<HTMLElement>('.favorites-section')!
    const buttons = container.querySelectorAll<HTMLButtonElement>('.favorite-item')
    const source = buttons[0]!
    const target = buttons[1]!
    target.getBoundingClientRect = () => ({
      x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 20, width: 100, height: 20,
      toJSON: () => ({})
    })

    const favoriteTransfer = new DataTransferStub()
    await act(async () => {
      dispatchDrag(source, 'dragstart', favoriteTransfer)
      dispatchDrag(target, 'dragover', favoriteTransfer, 1)
      dispatchDrag(target, 'drop', favoriteTransfer, 1)
    })
    expect(onReorder).toHaveBeenCalledWith('home', 'desktop', 'before')

    const directoryTransfer = new DataTransferStub()
    directoryTransfer.setData(FAVORITE_PATHS_DRAG_TYPE, JSON.stringify(['/tmp/project']))
    await act(async () => {
      dispatchDrag(section, 'dragover', directoryTransfer)
      dispatchDrag(section, 'drop', directoryTransfer)
    })
    expect(onAddDirectories).toHaveBeenCalledWith(['/tmp/project'], 2)
  })
})

class DataTransferStub {
  dropEffect: DataTransfer['dropEffect'] = 'none'
  effectAllowed: DataTransfer['effectAllowed'] = 'uninitialized'
  private readonly values = new Map<string, string>()

  get types(): readonly string[] {
    return [...this.values.keys()]
  }

  getData(type: string): string {
    return this.values.get(type) ?? ''
  }

  setData(type: string, value: string): void {
    this.values.set(type, value)
  }
}

function dispatchDrag(
  element: Element,
  type: string,
  dataTransfer: DataTransferStub,
  clientY = 0
): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientY })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  element.dispatchEvent(event)
}
