"use client"

import { useEffect, useRef, useState } from "react"
import { signOut, useSession } from "next-auth/react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import NotificationBell from "@/components/notification-bell"
import { UserRole } from "@/lib/database-enums"
import { hasAnyRole, normalizeRole } from "@/lib/roles"
import { isCouponCapabilityEnabled } from "@/application/customer-capabilities"

interface HeaderLink {
  href: string
  label: string
}

interface HeaderGroup {
  id: string
  label: string
  links: HeaderLink[]
}

interface HeaderNavigation {
  primary: HeaderLink[]
  groups: HeaderGroup[]
  utility: HeaderLink[]
}

function getNavigation(role?: string): HeaderNavigation {
  const normalizedRole = normalizeRole(role)
  const groups: HeaderGroup[] = [
    {
      id: "operativa",
      label: "Operativa",
      links: [
        { href: "/socio/fondo", label: "Fondo" },
        { href: "/socio/historial-turnos", label: "Historial de Turnos" },
        { href: "/socio/efectivo", label: "Efectivo" },
        { href: "/empleado", label: "Turno" },
      ],
    },
    {
      id: "gestion",
      label: "Gestión",
      links: [
        { href: "/socio/inventario", label: "Inventario" },
        { href: "/socio/facturas", label: "Facturas" },
        { href: "/socio/gastos", label: "Gastos corrientes" },
        { href: "/gestoria", label: "Gestoría" },
        { href: "/gestoria/tickets", label: "Tickets de turnos" },
        { href: "/socio/pagos", label: "Pagos" },
        { href: "/socio/equipo", label: "Equipo" },
        { href: "/encargos", label: "Encargos" },
        { href: "/cupones", label: "Cupones" },
      ],
    },
  ]

  if (normalizedRole === UserRole.ADMIN) {
    return {
      primary: [{ href: "/socio", label: "Dashboard" }],
      groups: groups.map((group) => ({
        ...group,
        links: group.links.map((link) => link.href === "/socio/inventario"
          ? { ...link, href: "/admin/inventario" }
          : link.href === "/socio/facturas"
            ? { ...link, href: "/admin/facturas" }
            : link.href === "/socio/gastos"
              ? { ...link, href: "/admin/gastos" }
              : link.href === "/socio/pagos"
                ? { ...link, href: "/admin/pagos" }
                : link.href === "/socio/equipo"
                  ? { ...link, href: "/admin/equipo" }
                  : link),
      })),
      utility: [{ href: "/admin", label: "Admin" }],
    }
  }
  if (normalizedRole === UserRole.PARTNER) {
    return {
      primary: [{ href: "/socio", label: "Dashboard" }],
      groups,
      utility: [],
    }
  }
  if (normalizedRole === UserRole.EMPLOYEE) {
    return {
      primary: [
        { href: "/empleado", label: "Turno" },
        { href: "/empleado/perfil", label: "Perfil" },
        { href: "/empleado/recepciones", label: "Recepciones" },
        { href: "/encargos", label: "Encargos" },
        { href: "/cupones", label: "Cupones" },
      ],
      groups: [],
      utility: [],
    }
  }
  if (normalizedRole === UserRole.BAKERY) {
    return {
      primary: [
        { href: "/encargos", label: "Encargos" },
        { href: "/obrador/perfil", label: "Perfil" },
        { href: "/cupones", label: "Cupones" },
      ],
      groups: [],
      utility: [],
    }
  }
  return { primary: [], groups: [], utility: [] }
}

export default function AppHeader({
  title,
  subtitle,
  links,
}: {
  title: string
  subtitle?: string
  links?: HeaderLink[]
}) {
  const { data: session } = useSession()
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const desktopNavRef = useRef<HTMLDivElement>(null)

  const unfilteredNavigation: HeaderNavigation = links && links.length > 0
    ? { primary: links, groups: [], utility: [] }
    : getNavigation(session?.user?.role)
  const couponsEnabled = isCouponCapabilityEnabled()
  const visibleLink = (link: HeaderLink) => couponsEnabled || !/^\/cupones(?:\/|$)/.test(link.href)
  const navigation: HeaderNavigation = {
    primary: unfilteredNavigation.primary.filter(visibleLink),
    groups: unfilteredNavigation.groups
      .map((group) => ({ ...group, links: group.links.filter(visibleLink) }))
      .filter((group) => group.links.length > 0),
    utility: unfilteredNavigation.utility.filter(visibleLink),
  }

  function isActive(href: string) {
    if (href === "/socio" || href === "/empleado" || href === "/admin" || href === "/gestoria") return pathname === href
    return pathname.startsWith(href)
  }

  function isGroupActive(group: HeaderGroup) {
    return group.links.some((link) => isActive(link.href))
  }

  function closeMenus() {
    setOpenMenu(null)
    setMenuOpen(false)
  }

  useEffect(() => {
    if (!openMenu) return

    function handlePointerDown(event: PointerEvent) {
      if (!desktopNavRef.current?.contains(event.target as Node)) setOpenMenu(null)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null)
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [openMenu])

  function handleSignOut() {
    void signOut({ callbackUrl: "/login" })
  }

  return (
    <header className="relative border-b border-gray-200 bg-white">
      <div className="app-container flex items-center justify-between gap-4 py-2 md:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Image
            src="/fans-logo-oscuro.png"
            alt="Fans"
            width={160}
            height={84}
            loading="eager"
            className="h-auto w-14 shrink-0 rounded object-contain sm:w-20"
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-gray-900 sm:text-lg">{title}</h1>
            {subtitle && <p className="break-words text-xs text-gray-500 [overflow-wrap:anywhere]">{subtitle}</p>}
          </div>
        </div>

        <div ref={desktopNavRef} className="hidden items-center gap-1 md:flex">
          <nav aria-label="Navegación principal" className="flex items-center gap-1">
            {navigation.primary.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={closeMenus}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={`ui-button px-3 ${isActive(link.href) ? "ui-button-primary" : "ui-button-subtle"}`}
              >
                {link.label}
              </Link>
            ))}

            {navigation.groups.map((group) => {
              const active = isGroupActive(group)
              const expanded = openMenu === group.id
              return (
                <div key={group.id} className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((current) => current === group.id ? null : group.id)}
                    aria-expanded={expanded}
                    aria-controls={`${group.id}-menu`}
                    className={`ui-button ui-button-subtle px-3 ${active || expanded ? "bg-gray-100 text-gray-900" : ""}`}
                  >
                    {group.label}
                    <svg aria-hidden="true" className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                    </svg>
                  </button>

                  {expanded && (
                    <div id={`${group.id}-menu`} className="ui-card absolute right-0 top-full z-40 mt-2 w-56 p-2 shadow-lg">
                      <p className="px-3 pb-2 pt-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">{group.label}</p>
                      <div className="space-y-1">
                        {group.links.map((link) => (
                          <Link
                            key={link.href}
                            href={link.href}
                            onClick={closeMenus}
                            aria-current={isActive(link.href) ? "page" : undefined}
                            className={`ui-button w-full justify-between px-3 ${isActive(link.href) ? "ui-button-primary" : "ui-button-subtle"}`}
                          >
                            {link.label}
                            {isActive(link.href) && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {navigation.utility.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={closeMenus}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={`ui-button px-3 ${isActive(link.href) ? "ui-button-primary" : "ui-button-subtle"}`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="ml-2 border-l border-gray-200 pl-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="ui-button ui-button-subtle px-3"
            >
              Salir
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => { setMenuOpen((current) => !current); setOpenMenu(null) }}
          className="ui-button min-h-11 min-w-11 shrink-0 p-2 md:hidden"
          aria-label="Menú"
          aria-expanded={menuOpen}
          aria-controls="fans-main-navigation"
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            {menuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {menuOpen && (
        <div id="fans-main-navigation" className="border-t bg-background p-4 md:hidden">
          <nav aria-label="Navegación móvil" className="space-y-4">
            {navigation.primary.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {navigation.primary.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={closeMenus}
                    aria-current={isActive(link.href) ? "page" : undefined}
                    className={`ui-button min-h-11 px-2 ${isActive(link.href) ? "ui-button-primary" : ""}`}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            )}

            {navigation.groups.map((group) => (
              <section key={group.id}>
                <h2 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">{group.label}</h2>
                <div className="grid grid-cols-2 gap-2">
                  {group.links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={closeMenus}
                      aria-current={isActive(link.href) ? "page" : undefined}
                      className={`ui-button min-h-11 px-2 ${isActive(link.href) ? "ui-button-primary" : ""}`}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </section>
            ))}

            {navigation.utility.length > 0 && (
              <section>
                <h2 className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">Administración</h2>
                <div className="grid grid-cols-2 gap-2">
                  {navigation.utility.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={closeMenus}
                      aria-current={isActive(link.href) ? "page" : undefined}
                      className={`ui-button min-h-11 px-2 ${isActive(link.href) ? "ui-button-primary" : ""}`}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </nav>

          <button
            type="button"
            onClick={handleSignOut}
            className="ui-button mt-4 min-h-11 w-full"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      <NotificationBell
        canManageCoupons={couponsEnabled && hasAnyRole(session?.user?.role, [UserRole.ADMIN, UserRole.PARTNER])}
        canSeeCouponNotifications={couponsEnabled && Boolean(session?.user)}
      />
    </header>
  )
}
