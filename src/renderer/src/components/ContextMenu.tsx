import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export interface ContextMenuAction {
  id: string
  label: string
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  separatorBefore?: boolean
  onSelect: () => void
}

interface ContextMenuProps {
  x: number
  y: number
  actions: ContextMenuAction[]
  onClose: () => void
}

export function ContextMenu({ x, y, actions, onClose }: ContextMenuProps): React.JSX.Element {
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (): void => onClose()
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('blur', close)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('blur', close)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [onClose])

  const left = Math.min(x, window.innerWidth - 238)
  const top = Math.min(y, window.innerHeight - Math.min(420, actions.length * 28 + 24))

  return createPortal(
    <div
      ref={menuRef}
      className="context-menu"
      style={{ left: Math.max(6, left), top: Math.max(6, top) }}
      role="menu"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {actions.map((action) => (
        <div key={action.id} className={action.separatorBefore ? 'context-menu-section' : undefined}>
          <button
            type="button"
            role="menuitem"
            className={action.danger ? 'danger' : undefined}
            disabled={action.disabled}
            onClick={() => {
              action.onSelect()
              onClose()
            }}
          >
            <span>{action.label}</span>
            {action.shortcut && <kbd>{action.shortcut}</kbd>}
          </button>
        </div>
      ))}
    </div>,
    document.body
  )
}
