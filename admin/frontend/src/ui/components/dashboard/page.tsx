import React, { useState, useMemo, useCallback } from 'react'
import { useNavStore, flattenRoutes } from '../../store/useNavStore'
import { AppSidebar, UserAvatar } from "../sidebar/app-sidebar"
import { HeaderToolbar } from "./HeaderToolbar"
import { Sparkles, ChevronRight, Lock } from "lucide-react"
import { AnnouncementBanner } from "./AnnouncementBanner"
import { CustomerSupportPanel } from "./CustomerSupportPanel"
import { AiAssistantPanel } from "./AiAssistantPanel"
import { QueryProvider } from "../../lib/queryClient"
import { api } from "../../lib/api"
import { useAppLanguage, useTranslation } from "../../lib/i18n"
interface NavRoute {
  id: string
  name: string
  route_path: string | null
  icon: string | null
  parent_id: string | null
  children: NavRoute[]
}
const PANEL_KEY = 'nav-panel'
interface Props {
  subdomain?: string
  children?: React.ReactNode
}
export default function Page({ subdomain = "", children }: Props) {
  const { routes } = useNavStore()
  const { t } = useTranslation()
  useAppLanguage()
  const [aiPanelOpen, setAiPanelOpen] = useState(false)
  const [supportDrawerOpen, setSupportDrawerOpen] = useState(false)
  const [activeRailItem, setActiveRailItem] = useState<string | null>(null)
  const panelOpen = activeRailItem !== null
  // Every nav link is a full page load, so the open panel is remembered until the user collapses it.
  React.useEffect(() => {
    try { setActiveRailItem(localStorage.getItem(PANEL_KEY)) } catch {}
  }, [])
  const setPanel = useCallback((id: string | null) => {
    setActiveRailItem(id)
    try { id ? localStorage.setItem(PANEL_KEY, id) : localStorage.removeItem(PANEL_KEY) } catch {}
  }, [])
  const handleRailItemClick = useCallback((route: NavRoute) => {
    if (activeRailItem === route.id) {
      setPanel(null)
    } else if (route.children.length === 0 && route.route_path) {
      // Leaf item has no panel: forget the open one so it doesn't steal the highlight on the next page.
      setPanel(null)
      window.location.href = route.route_path
    } else {
      setPanel(route.id)
    }
  }, [activeRailItem, setPanel])
  // The workspace used up a window of its plan: pages marked Paid are locked until it refills or a plan is bought.
  const [overLimit, setOverLimit] = useState(false)
  React.useEffect(() => {
    api.post('/graphql', { query: 'query { myBilling { over_limit } }' })
      .then((r) => setOverLimit(!!r.data?.data?.myBilling?.over_limit))
      .catch(() => {})
  }, [])
  const handlePanelClose = useCallback(() => setPanel(null), [setPanel])
  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && e.altKey) {
        e.preventDefault()
        setAiPanelOpen(prev => !prev)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])
  const crumbs = useMemo(() => {
    if (typeof window === 'undefined') return []
    const currentPath = window.location.pathname
    const flat = flattenRoutes(routes)
    const matched = flat.find(r => r.route_path && r.route_path === currentPath)
    if (!matched) return []
    const chain: typeof flat = []
    let current: (typeof flat)[0] | undefined = matched
    const byId = new Map(flat.map(r => [r.id, r]))
    while (current) {
      chain.unshift(current)
      current = current.parent_id ? byId.get(current.parent_id) : undefined
    }
    return chain
  }, [routes, typeof window !== 'undefined' ? window.location.pathname : ''])
  const rootLabel = subdomain
    ? subdomain.charAt(0).toUpperCase() + subdomain.slice(1)
    : t('shell.dashboard')
  return (
    <QueryProvider>
    <div className="flex h-screen w-full overflow-hidden">
      {}
      <AppSidebar
        subdomain={subdomain}
        panelOpen={panelOpen}
        activeRailItem={activeRailItem}
        onRailItemClick={handleRailItemClick}
        onPanelClose={handlePanelClose}
        onSupportClick={() => setSupportDrawerOpen(true)}
      />
      {/* Content floats as a panel matching the sidebar: same gutters, radius, border and surface. */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0 p-2">
        <div className="flex flex-1 flex-col overflow-hidden min-h-0 rounded-2xl border border-sidebar-border bg-sidebar shadow-sm">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
          {}
          <nav aria-label={t('shell.breadcrumb')} className="flex-1 min-w-0">
            <ol className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
              <li className="hidden md:block">
                <a href="/" className="hover:text-foreground transition-colors">{rootLabel}</a>
              </li>
              {crumbs.map((crumb, i) => (
                <React.Fragment key={crumb.id}>
                  <li aria-hidden="true" className="hidden md:block"><ChevronRight className="w-3.5 h-3.5 opacity-60" /></li>
                  <li className="hidden md:block truncate">
                    {i === crumbs.length - 1 || !crumb.route_path ? (
                      <span aria-current="page" className="text-foreground">{crumb.name}</span>
                    ) : (
                      <a href={crumb.route_path} className="hover:text-foreground transition-colors">{crumb.name}</a>
                    )}
                  </li>
                </React.Fragment>
              ))}
              {crumbs.length === 0 && (
                <>
                  <li aria-hidden="true" className="hidden md:block"><ChevronRight className="w-3.5 h-3.5 opacity-60" /></li>
                  <li><span aria-current="page" className="text-foreground">{t('shell.home')}</span></li>
                </>
              )}
            </ol>
          </nav>
          {}
          <div className="flex items-center gap-1 shrink-0">
            <HeaderToolbar subdomain={subdomain} onToggleAi={() => setAiPanelOpen(!aiPanelOpen)} />
            <div className="w-px h-5 bg-border mx-1" />
            <UserAvatar />
          </div>
        </header>
        {}
        <AnnouncementBanner />
        {}
        <div className="flex flex-1 overflow-hidden min-h-0">
          {}
          {supportDrawerOpen && (
            <CustomerSupportPanel onClose={() => setSupportDrawerOpen(false)} />
          )}
          {}
          <div className="flex flex-1 flex-col overflow-hidden min-w-0">
            {overLimit && crumbs.some((c) => c.is_paid) ? <PaidLock /> : children ?? (
              <div className="flex flex-1 flex-col gap-4 p-4 overflow-auto">
                <div className="grid auto-rows-min gap-4 md:grid-cols-3">
                  <div className="aspect-video rounded-xl bg-muted/50" />
                  <div className="aspect-video rounded-xl bg-muted/50" />
                  <div className="aspect-video rounded-xl bg-muted/50" />
                </div>
                <div className="flex-1 rounded-xl bg-muted/50 min-h-96" />
              </div>
            )}
          </div>
          {}
          {aiPanelOpen && <AiAssistantPanel onClose={() => setAiPanelOpen(false)} />}
        </div>
        </div>
      </div>
    </div>
    </QueryProvider>
  )
}
function PaidLock() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-warning/10 text-warning flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-foreground">{t('shell.paidTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('shell.paidBody')}</p>
        </div>
        <a href="/mcp/plan" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
          <Sparkles className="w-4 h-4" /> {t('shell.seePlans')}
        </a>
      </div>
    </div>
  )
}
