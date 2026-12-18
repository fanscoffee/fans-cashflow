"use client"

import { useCallback, useEffect, useRef, useState } from "react"

interface InvoiceActionsProps {
  canEdit: boolean
  canDelete: boolean
  canResolve: boolean
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onResolve: () => void
}

export default function InvoiceActions({ canEdit, canDelete, canResolve, onView, onEdit, onDelete, onResolve }: InvoiceActionsProps) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const handleClickOutside = useCallback((event: MouseEvent) => {
    if (
      menuRef.current && !menuRef.current.contains(event.target as Node) &&
      triggerRef.current && !triggerRef.current.contains(event.target as Node)
    ) {
      setOpen(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [handleClickOutside, open])

  function toggleMenu() {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      setMenuPos({ top: rect.bottom + 4, left: rect.right - 224 })
    }
    setOpen((current) => !current)
  }

  function runAction(action: () => void) {
    setOpen(false)
    action()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        className="ui-button ui-button-subtle ui-button-icon"
        aria-label="Acciones"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="mx-auto h-5 w-5" aria-hidden="true">
          <circle cx="12" cy="5" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          className="ui-card fixed z-50 w-56 max-w-[calc(100vw-1rem)] overflow-y-auto p-1 shadow-lg"
          style={{ top: menuPos.top, left: menuPos.left }}
        >
          <button type="button" role="menuitem" onClick={() => runAction(onView)} className="ui-menu-item">
            Ver factura
          </button>
          {canResolve && <button type="button" role="menuitem" onClick={() => runAction(onResolve)} className="ui-menu-item text-amber-800 hover:bg-amber-50">Resolver incidencia</button>}
          {(canEdit || canDelete) && <div className="my-1 border-t border-gray-100" />}
          {canEdit && <button type="button" role="menuitem" onClick={() => runAction(onEdit)} className="ui-menu-item">Editar</button>}
          {canDelete && <button type="button" role="menuitem" onClick={() => runAction(onDelete)} className="ui-menu-item text-red-700 hover:bg-red-50">Eliminar</button>}
        </div>
      )}
    </>
  )
}
