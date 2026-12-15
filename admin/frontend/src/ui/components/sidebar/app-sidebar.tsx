import * as React from "react"
import { useEffect, useRef, useState, useCallback } from "react"
import {
  Loader2, ShieldOff, ChevronRight, ChevronLeft, ChevronDown,
  LogOut, User, ShieldCheck, Settings, Home, Headset
} from "lucide-react"
import * as LucideIcons from "lucide-react"
import { useAuthStore } from "../../store/useAuthStore"
import { useNavStore } from "../../store/useNavStore"
import { api } from "../../lib/api"
import { clearAuthCookie, goToRootLogin } from "../../lib/auth-cookie"
import { cn, lucideName } from "../../lib/utils"
import Tooltip from "@mui/material/Tooltip"
import { tooltipSlotProps } from "../../lib/ui"
import { useTranslation } from "../../lib/i18n"
interface NavRoute {
  id: string
  name: string
  route_path: string | null
  route_code: string | null
  icon: string | null
  sort_order: number | null
  parent_id: string | null
  can_create: boolean
  can_read: boolean
  can_update: boolean
  can_delete: boolean
  can_archive: boolean
  is_paid: boolean
  children: NavRoute[]
}
const MY_NAVIGATION_QUERY = `
  query MyNavigation($domain: String) {
    myNavigation(domain: $domain) {
      id name route_path route_code icon sort_order parent_id
      can_create can_read can_update can_delete can_archive is_paid
      children {
        id name route_path route_code icon sort_order parent_id
        can_create can_read can_update can_delete can_archive is_paid
        children {
          id name route_path route_code icon sort_order parent_id
          can_create can_read can_update can_delete can_archive is_paid
          children { id name route_path route_code icon sort_order parent_id
            can_create can_read can_update can_delete can_archive is_paid children { id name } }
        }
      }
    }
  }
`
function NavIcon({ name, className }: { name: string | null; className?: string }) {
  if (!name) return <Home className={className ?? "w-4 h-4 shrink-0"} />
  const Icon = (LucideIcons as Record<string, unknown>)[lucideName(name)] as React.ElementType | undefined
  if (!Icon) return <Home className={className ?? "w-4 h-4 shrink-0"} />
  return <Icon className={className ?? "w-4 h-4 shrink-0"} />
}
// True when the page at `path` is this route or lives somewhere under it.
export function ownsPath(route: NavRoute, path: string): boolean {
  const p = route.route_path
  return (p != null && (path === p || path.startsWith(p + "/"))) ||
    (route.children?.some(c => ownsPath(c, path)) ?? false)
}
// How closely a route holds the page: the length of its longest matching path (a section's dashboard at /hr owns
// every /hr/... page, but /hr/employees holds /hr/employees more closely), or -1 when it doesn't hold it at all.
function matchLength(route: NavRoute, path: string): number {
  const p = route.route_path
  const own = p != null && (path === p || path.startsWith(p + "/")) ? p.length : -1
  return Math.max(own, ...(route.children ?? []).map(c => matchLength(c, path)))
}
/** The rail item for the current page: the one that holds it most closely */
export function railOwner<T extends NavRoute>(routes: T[], path: string): T | undefined {
  let best: T | undefined, bestLen = -1
  for (const r of routes) { const n = matchLength(r, path); if (n > bestLen) { best = r; bestLen = n } }
  return best
}
function RailItem({
  route,
  active,
  onClick,
}: {
  route: NavRoute
  active: boolean
  onClick: () => void
}) {
  return (
    <Tooltip title={route.name} placement="right" enterDelay={300} slotProps={tooltipSlotProps}>
      <button
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex h-12 w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors duration-200",
          active
            ? "bg-sidebar-primary/15 text-sidebar-primary ring-1 ring-inset ring-sidebar-primary/25"
            : "text-sidebar-foreground/55 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        {/* A soft glowing marker on the rail's edge shows where you are. */}
        {active && (
          <span className="absolute -left-2 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-sidebar-primary shadow-[0_0_12px_2px] shadow-sidebar-primary/50" />
        )}
        <NavIcon name={route.icon} className="size-[18px] shrink-0" />
        {/* Tooltips need a mouse; on a tablet the name under the icon is the only label. */}
        <span className="w-full truncate px-0.5 text-center text-[9px] leading-tight">{route.name}</span>
      </button>
    </Tooltip>
  )
}
function PanelSubItem({ route, depth = 0 }: { route: NavRoute; depth?: number }) {
  const [open, setOpen] = useState(true)
  const href = route.route_path ?? "#"
  const isActive =
    typeof window !== "undefined" && window.location.pathname === href
  const hasChildren = route.children.length > 0
  // Top-level pages get an icon tile; nested pages hang off a guide line and stay plain text.
  const tile = depth === 0
  if (!hasChildren) {
    return (
      <a
        href={href}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "group/item flex min-w-0 items-center gap-2.5 rounded-xl text-sm transition-colors",
          tile ? "h-9 px-1.5" : "h-8 px-2.5 text-[13px]",
          isActive
            ? "bg-sidebar-primary/12 font-medium text-sidebar-primary"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        {tile && (
          <span className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-lg transition-colors",
            isActive
              ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm shadow-sidebar-primary/30"
              : "bg-sidebar-foreground/[0.06] text-sidebar-foreground/60 group-hover/item:text-sidebar-foreground",
          )}>
            <NavIcon name={route.icon} className="size-3.5 shrink-0" />
          </span>
        )}
        <span className="truncate">{route.name}</span>
      </a>
    )
  }
  return (
    <div>
      <button
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        className={cn(
          "group/item flex w-full items-center gap-2.5 rounded-xl text-sm transition-colors",
          tile ? "h-9 px-1.5" : "h-8 px-2.5 text-[13px]",
          "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        {tile && (
          <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-sidebar-foreground/[0.06] text-sidebar-foreground/60 group-hover/item:text-sidebar-foreground">
            <NavIcon name={route.icon} className="size-3.5 shrink-0" />
          </span>
        )}
        <span className="flex-1 truncate text-left">{route.name}</span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-sidebar-foreground/40 transition-transform duration-200",
            !open && "-rotate-90",
          )}
        />
      </button>
      {open && (
        <div className="ml-[1.1rem] mt-0.5 space-y-0.5 border-l border-sidebar-border pl-2">
          {route.children.map(child => (
            <PanelSubItem key={child.id} route={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}
function ExpandedPanel({
  route,
  subdomain,
  onClose,
}: {
  route: NavRoute
  subdomain: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  return (
    <nav aria-label={route.name} className="flex h-full w-60 shrink-0 flex-col rounded-2xl border border-sidebar-border bg-sidebar shadow-sm">
      <div className="flex h-14 shrink-0 items-center gap-2.5 px-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary/15 text-sidebar-primary">
          <NavIcon name={route.icon} className="size-4 shrink-0" />
        </span>
        <span className="flex-1 truncate font-heading text-base font-medium text-sidebar-foreground">{route.name}</span>
        <button
          onClick={onClose}
          aria-label={t('shell.collapseMenu')}
          className="flex size-7 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/40 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <ChevronLeft className="size-4" />
        </button>
      </div>
      <div className="mx-3 mb-2 h-px shrink-0 bg-sidebar-border" />
      <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3 scrollbar-thin">
        {route.children.length === 0 ? (
          <PanelSubItem route={route} />
        ) : (
          route.children.map(child => (
            <PanelSubItem key={child.id} route={child} />
          ))
        )}
      </div>
    </nav>
  )
}
export interface AppSidebarProps {
  subdomain?: string
  panelOpen: boolean
  activeRailItem: string | null
  onRailItemClick: (route: NavRoute) => void
  onPanelClose: () => void
  onSupportClick: () => void
}
export function AppSidebar({
  subdomain = "",
  panelOpen,
  activeRailItem,
  onRailItemClick,
  onPanelClose,
  onSupportClick,
}: AppSidebarProps) {
  const { t } = useTranslation()
  const { token } = useAuthStore()
  const [routes, setRoutes] = useState<NavRoute[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const { setRoutes: setNavStore } = useNavStore()
  useEffect(() => {
    if (!token) return
    api
      .post(
        "/graphql",
        { query: MY_NAVIGATION_QUERY, variables: { domain: subdomain || null } },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      .then(res => {
        if (res.data.errors) throw new Error(res.data.errors[0]?.message)
        const nav = res.data.data?.myNavigation ?? []
        setRoutes(nav)
        setNavStore(nav)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [token, subdomain])
  const activeRoute = routes.find(r => r.id === activeRailItem) ?? null
  // One highlighted rail item: the open panel wins, otherwise the item that holds the current page.
  const path = typeof window !== "undefined" ? window.location.pathname : ""
  const railActiveId = activeRoute?.id ?? railOwner(routes, path)?.id
  return (
    // Rail and panel float as frosted cards over the dot grid.
    <div className="flex h-full shrink-0 py-2 pl-2">
      <div className="flex h-full w-16 shrink-0 flex-col items-center rounded-2xl border border-sidebar-border bg-sidebar shadow-sm">
        <div className="flex h-14 shrink-0 items-center justify-center">
          <div className="flex size-9 items-center justify-center rounded-xl bg-sidebar-primary text-sm font-semibold text-sidebar-primary-foreground ring-4 ring-sidebar-primary/15">
            {subdomain ? subdomain[0].toUpperCase() : "W"}
          </div>
        </div>
        {/* Lines up with the panel and page-header dividers. */}
        <div className="h-px w-6 shrink-0 bg-sidebar-border" />
        <div className="flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto overflow-x-hidden py-2 scrollbar-none">
          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="size-4 animate-spin text-sidebar-foreground/40" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-center py-4">
              <ShieldOff className="size-4 text-sidebar-foreground/30" />
            </div>
          ) : (
            routes.map(route => (
              <RailItem
                key={route.id}
                route={route}
                active={route.id === railActiveId}
                onClick={() => onRailItemClick(route)}
              />
            ))
          )}
        </div>
        <div className="flex shrink-0 flex-col items-center pb-2 pt-1">
          <div className="mb-2 h-px w-6 bg-sidebar-border" />
          <Tooltip title={t('shell.supportChat')} placement="right" enterDelay={300} slotProps={tooltipSlotProps}>
            <button
              onClick={onSupportClick}
              aria-label={t('shell.supportChat')}
              className="flex size-10 items-center justify-center rounded-xl text-sidebar-foreground/50 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <Headset className="size-[18px]" />
            </button>
          </Tooltip>
        </div>
      </div>
      {/* Mounted once the nav has loaded, so a remembered open panel shows at full width instead of sliding in on every page. */}
      {!loading && (
        <div
          className={cn(
            "h-full overflow-hidden transition-[width] duration-200",
            panelOpen && activeRoute ? "w-[15.5rem]" : "w-0",
          )}
        >
          {activeRoute && (
            <div className="h-full pl-2">
              <ExpandedPanel
                route={activeRoute}
                subdomain={subdomain}
                onClose={onPanelClose}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
const PROFILE_NAV_QUERY = `
  query {
    myProfileNavigation {
      id name route_path route_code icon sort_order parent_id
      can_read
      children {
        id name route_path route_code icon sort_order parent_id
        can_read
        children { id name route_path route_code icon sort_order parent_id can_read children { id name route_path can_read children { id name route_path can_read } } }
      }
    }
  }
`
export function UserAvatar() {
  const { t } = useTranslation()
  const { user, logout, token } = useAuthStore()
  const [open, setOpen] = useState(false)
  const [profileRoutes, setProfileRoutes] = useState<NavRoute[]>([])
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])
  useEffect(() => {
    if (!token || profileRoutes.length > 0) return
    api
      .post(
        "/graphql",
        { query: PROFILE_NAV_QUERY },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      .then(res => {
        if (res.data.errors) return
        setProfileRoutes(res.data.data?.myProfileNavigation ?? [])
      })
      .catch(() => {})
  }, [token])
  if (!user) return null
  const initials = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase()
  const fullName = `${user.firstName} ${user.lastName}`.trim()
  return (
    <div ref={ref} className="relative">
      {}
      {open && (
        <div className="absolute top-full right-0 mt-2 w-56 rounded-xl border border-border bg-popover shadow-xl z-50">
          <div className="px-4 py-3 border-b border-border rounded-t-xl">
            <p className="text-sm font-semibold leading-tight">{fullName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{user.email}</p>
          </div>
          <div className="py-1">
            <a
              href="/profile"
              className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-accent transition-colors"
              onClick={() => setOpen(false)}
            >
              <User className="w-4 h-4" /> {t('shell.myProfile')}
            </a>
            {}
            {profileRoutes.length > 0 && (
              <>
                <div className="mx-4 my-1 border-t border-border/50" />
                {profileRoutes.map(route => (
                  <ProfileDropdownItem key={route.id} route={route} onClose={() => setOpen(false)} />
                ))}
              </>
            )}
            <div className="mx-4 my-1 border-t border-border/50" />
            <button
              onClick={async () => {
                setOpen(false)
                // End the session on the server too, so the token stops working even if a copy is left behind.
                await api.post('/graphql', { query: 'mutation { logout }' }).catch(() => {})
                await clearAuthCookie()
                logout()
                goToRootLogin()
              }}
              className="flex w-full items-center gap-2 px-4 py-2 text-sm text-destructive hover:bg-accent transition-colors"
            >
              <LogOut className="w-4 h-4" /> {t('shell.logout')}
            </button>
          </div>
        </div>
      )}
      {}
      <button
        onClick={() => setOpen(v => !v)}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-semibold ring-2 ring-transparent hover:ring-primary/30 transition-all"
        title={fullName}
      >
        {initials}
        {user.two_fa_enabled && (
          <ShieldCheck className="absolute -bottom-0.5 -right-0.5 w-3 h-3 text-success bg-background rounded-full" />
        )}
      </button>
    </div>
  )
}
function ProfileDropdownItem({ route, depth = 0, onClose }: { route: NavRoute; depth?: number; onClose: () => void }) {
  const [open, setOpen] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasChildren = route.children.length > 0
  const href = route.route_path ?? "#"
  const isActive = typeof window !== "undefined" && window.location.pathname === href
  function handleMouseEnter() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    setOpen(true)
  }
  function handleMouseLeave() {
    closeTimer.current = setTimeout(() => setOpen(false), 100)
  }
  if (!hasChildren) {
    return (
      <a
        href={href}
        onClick={onClose}
        className={cn(
          "flex items-center gap-2 px-4 py-1.5 text-sm transition-colors min-w-0",
          isActive ? "text-primary bg-accent font-medium" : "hover:bg-accent text-foreground/80 hover:text-foreground",
        )}
      >
        <NavIcon name={route.icon} className="w-3.5 h-3.5 shrink-0 opacity-60" />
        <span className="truncate">{route.name}</span>
        {isActive && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
      </a>
    )
  }
  return (
    <div
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        className={cn(
          "flex w-full items-center gap-2 px-4 py-1.5 text-sm transition-colors",
          open ? "bg-accent text-foreground" : "hover:bg-accent text-foreground/70"
        )}
      >
        <NavIcon name={route.icon} className="w-3.5 h-3.5 shrink-0 opacity-60" />
        <span className="truncate flex-1 text-left font-medium">{route.name}</span>
        <ChevronRight className="w-3 h-3 shrink-0 opacity-40 ml-auto rotate-180" />
      </button>
      {}
      {open && (
        <div className="absolute right-full top-0 w-2 h-full" />
      )}
      {}
      {open && (
        <div
          className="absolute right-full top-0 mr-2 min-w-44 rounded-xl border border-border bg-popover shadow-xl z-50 overflow-hidden py-1"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {route.children.map(child => (
            <ProfileDropdownItem key={child.id} route={child} depth={depth + 1} onClose={onClose} />
          ))}
        </div>
      )}
    </div>
  )
}
