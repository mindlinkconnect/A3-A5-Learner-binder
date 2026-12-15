"use client"
import * as React from "react"
import { useState, useEffect, useRef, useMemo } from "react"
import {
  Search, Bell, Sun, Moon, LayoutGrid, GitBranch,
  Check, X, Info, AlertTriangle, CheckCircle2, Sparkles,
  Archive, ArchiveRestore, ExternalLink, Plus, Loader2,
} from "lucide-react"
import * as LucideIcons from "lucide-react"
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react"
import Tooltip from "@mui/material/Tooltip"
import { panelCls, tooltipSlotProps } from "../../lib/ui"
import { useQuery, keepPreviousData } from "@tanstack/react-query"
import { useNavStore, flattenRoutes } from "../../store/useNavStore"
import { OrgSwitcher } from "./OrgSwitcher"
import { useAuthStore } from "../../store/useAuthStore"
import { useBranchStore } from "../../store/useBranchStore"
import { useOrgStore } from "../../store/useOrgStore"
import { authHandoffUrl } from "../../lib/auth-handoff"
import { useNotificationStore, type NotificationItem } from "../../store/useNotificationStore"
import { cn, lucideName } from "../../lib/utils"
import { api } from "../../lib/api"
import { apiUrl, SHOP_NETWORK } from "../../lib/shop-network"
import { appHost } from "../../lib/app-hosts"
import { relativeTime, useTranslation } from "../../lib/i18n"
interface Branch {
  id: string
  name: string
  code: string | null
}
const NOTIFICATIONS_QUERY = `
  query MyNotifications($filter: String, $limit: Int, $offset: Int) {
    myNotifications(filter: $filter, limit: $limit, offset: $offset) {
      id title message type url scope created_at is_read is_archived
    }
    myNotificationsCount(filter: $filter)
  }
`
const NOTIFICATION_SUBSCRIPTION = `
  subscription {
    notificationReceived {
      id title message type url scope created_at is_read is_archived
    }
  }
`
const MARK_READ_MUT      = `mutation($id:String!){ markNotificationRead(id:$id) }`
const MARK_ALL_READ_MUT  = `mutation{ markAllNotificationsRead }`
const ARCHIVE_MUT        = `mutation($id:String!){ archiveNotification(id:$id) }`
const UNARCHIVE_MUT      = `mutation($id:String!){ unarchiveNotification(id:$id) }`
const iconBtn = "flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
interface SearchResult {
  route_id:    string
  route_name:  string
  route_path:  string | null
  route_code:  string | null
  perm:        string
  record_id:   string | null
  matched_key: string
  matched_val: string
  preview:     string
  link:        string
}
const PERM_COLORS: Record<string, string> = {
  edit:    'text-info bg-info/10 border-info/20',
  archive: 'text-warning bg-warning/10 border-warning/20',
  view:    'text-success bg-success/10 border-success/20',
}
const PERM_LABELS: Record<string, string> = {
  edit:    'search.permEdit',
  archive: 'search.permArchive',
  view:    'search.permView',
}
function highlight(text: string, term: string): React.ReactNode {
  if (!term || !text) return text
  const idx = text.toLowerCase().indexOf(term.toLowerCase())
  if (idx === -1) return text
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-primary/25 text-foreground rounded-sm px-0.5 font-semibold">
        {text.slice(idx, idx + term.length)}
      </mark>
      {text.slice(idx + term.length)}
    </>
  )
}
function GlobalSearch({ subdomain, onToggleAi }: { subdomain: string; onToggleAi?: () => void }) {
  const { t } = useTranslation()
  const [open, setOpen]             = useState(false)
  const [query, setQuery]           = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [activeIdx, setActiveIdx]   = useState(0)
  const inputRef                    = React.useRef<HTMLInputElement>(null)
  const listRef                     = React.useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen(v => !v)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50)
      setQuery('')
      setActiveIdx(0)
    }
  }, [open])
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(query.trim()); setActiveIdx(0) }, 280)
    return () => clearTimeout(t)
  }, [query])
  const { data, isFetching: loading } = useQuery({
    queryKey: ['global-search', subdomain, debouncedQ],
    enabled: open && debouncedQ.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    queryFn: async () => {
      // Scoped to this subdomain's routes, like the sidebar.
      const res = await api.post('/graphql', {
        query: `query($q:String!,$domain:String){
          globalSearch(q:$q,domain:$domain){
            route_id route_name route_path route_code perm
            record_id matched_key matched_val preview link
          }
        }`,
        variables: { q: debouncedQ, domain: subdomain || null },
      })
      if (res.data.errors) throw new Error(res.data.errors[0]?.message)
      return {
        legacy: (res.data.data?.globalSearch ?? []) as SearchResult[],
      }
    },
  })
  const results: SearchResult[] = data?.legacy ?? []
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!results.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx(i => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const r = results[activeIdx]
      if (r) { window.location.href = r.link; setOpen(false) }
    }
  }
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${activeIdx}"]`) as HTMLElement | null
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIdx])
  const grouped = useMemo(() => {
    const map = new Map<string, { name: string; items: SearchResult[] }>()
    for (const r of results) {
      if (!map.has(r.route_id)) map.set(r.route_id, { name: r.route_name, items: [] })
      map.get(r.route_id)!.items.push(r)
    }
    return map
  }, [results])
  const q = query.trim()
  return (
    <>
      {}
      {/* The search opener is a real button (reachable by Tab); the AI button sits beside it, not inside it. */}
      <div className="flex items-center gap-2 h-8 min-w-[240px] px-2 rounded-lg border border-border bg-muted/30 hover:bg-muted/60 text-muted-foreground text-sm transition-colors group">
        <button type="button" onClick={() => setOpen(true)} aria-label={t('search.open')} aria-haspopup="dialog"
          className="flex flex-1 items-center gap-2 h-full text-left rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <Search className="w-3.5 h-3.5 pl-1 shrink-0" />
          <span className="flex-1 text-xs">{t('search.button')}</span>
        </button>
        <Tooltip
          slotProps={tooltipSlotProps}
          title={<>{t('search.askAi')} <kbd className="ml-1 bg-background text-foreground px-1 py-0.5 rounded-md text-[9px] font-mono border border-border">Alt K</kbd></>}
        >
          <button
            onClick={(e) => { e.stopPropagation(); onToggleAi?.(); }}
            className="flex items-center px-1.5 py-1 rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary text-[10px] font-medium transition-all group/ai"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary group-hover/ai:text-lilac transition-colors shrink-0" />
            <span className="w-0 overflow-hidden opacity-0 group-hover/ai:w-auto group-hover/ai:opacity-100 group-hover/ai:ml-1 transition-all duration-300 whitespace-nowrap">
              {t('search.askAiShort')}
            </span>
          </button>
        </Tooltip>
        <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-md border border-border bg-background/50 px-1.5 py-0.5 text-[10px] font-mono opacity-70 shrink-0">
          ⌘K
        </kbd>
      </div>
      {}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh]"
          onClick={() => setOpen(false)}
        >
          {}
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          {}
          <div
            className="relative w-full max-w-xl mx-4 rounded-2xl border border-border/60 bg-popover shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border/50">
              <Search className="w-4 h-4 text-muted-foreground shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('search.placeholder')}
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                {loading && (
                  <svg className="w-3.5 h-3.5 animate-spin text-muted-foreground" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/>
                  </svg>
                )}
                {query && (
                  <button onClick={() => { setQuery(''); inputRef.current?.focus() }} aria-label={t('search.clear')}
                    className="text-muted-foreground hover:text-foreground transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <kbd className="inline-flex items-center rounded-md border border-border px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">ESC</kbd>
              </div>
            </div>
            {}
            <div ref={listRef} className="max-h-[420px] overflow-y-auto scrollbar-thin">
              {}
              {!q && (
                <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground/50">
                  <Search className="w-8 h-8 opacity-30" />
                  <p className="text-xs">{t('search.minChars')}</p>
                  <p className="text-[10px] opacity-60">{t('search.permissionNote')}</p>
                </div>
              )}
              {}
              {q && loading && results.length === 0 && (
                <div className="p-4 space-y-3">
                  {[1,2,3].map(i => (
                    <div key={i} className="rounded-lg p-3 border border-border/30 animate-pulse space-y-2">
                      <div className="h-3 bg-muted rounded-md w-1/3" />
                      <div className="h-2 bg-muted/60 rounded-md w-2/3" />
                    </div>
                  ))}
                </div>
              )}
              {}
              {q.length >= 2 && !loading && results.length === 0 && (
                <div className="flex flex-col items-center justify-center py-14 gap-2 text-muted-foreground/50">
                  <Search className="w-7 h-7 opacity-30" />
                  <p className="text-xs">{t('search.noResults', { q })}</p>
                  <p className="text-[10px] opacity-60">{t('search.tryDifferent')}</p>
                </div>
              )}
              {}
              {results.length > 0 && (
                <div className="p-2">
                  {Array.from(grouped.entries()).map(([routeId, group]) => {
                    const groupIndices = group.items.map(item =>
                      results.findIndex(r => r === item)
                    )
                    return (
                      <div key={routeId} className="mb-1">
                        {}
                        <div className="flex items-center gap-2 px-2 py-1.5">
                          <span className="text-[10px] font-semibold text-muted-foreground">
                            {group.name}
                          </span>
                          <div className="flex-1 h-px bg-border/50" />
                        </div>
                        {}
                        {group.items.map((item, ii) => {
                          const globalIdx = groupIndices[ii]
                          const isActive = globalIdx === activeIdx
                          return (
                            <a
                              key={`${item.route_id}-${item.record_id}-${ii}`}
                              data-idx={globalIdx}
                              href={item.link}
                              onClick={() => setOpen(false)}
                              onMouseEnter={() => setActiveIdx(globalIdx)}
                              className={cn(
                                'flex items-start gap-3 w-full px-3 py-2.5 rounded-lg text-left transition-all',
                                isActive ? 'bg-primary/10 border border-primary/20' : 'hover:bg-muted/50 border border-transparent',
                              )}
                            >
                              {}
                              <span className={cn(
                                'mt-0.5 shrink-0 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9px] font-semibold',
                                PERM_COLORS[item.perm] ?? PERM_COLORS.view,
                              )}>
                                {PERM_LABELS[item.perm] ? t(PERM_LABELS[item.perm]) : item.perm}
                              </span>
                              {}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-foreground leading-snug truncate">
                                  {highlight(item.matched_val || item.preview, q)}
                                </p>
                                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                                  {item.matched_key && (
                                    <span className="font-medium text-muted-foreground/70">{item.matched_key}: </span>
                                  )}
                                  {item.preview}
                                </p>
                              </div>
                              {}
                              {isActive && (
                                <span className="shrink-0 text-[10px] text-muted-foreground mt-1">↵</span>
                              )}
                            </a>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {}
            <div className="flex items-center justify-between px-4 py-2 border-t border-border/50 text-[10px] text-muted-foreground/60">
              <span>{t('search.footer')}</span>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1"><kbd className="font-mono border border-border rounded-md px-1">↑↓</kbd> {t('search.navigate')}</span>
                <span className="flex items-center gap-1"><kbd className="font-mono border border-border rounded-md px-1">↵</kbd> {t('search.openResult')}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
// Individual workspaces have no teams.
function BranchFilterGate() {
  const kind = useOrgStore((s) => s.company?.kind)
  return kind === 'individual' ? null : <BranchFilter />
}
function BranchFilter() {
  const { t } = useTranslation()
  const [branches, setBranches] = useState<Branch[]>([])
  const [canAdd, setCanAdd] = useState(false)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const { token } = useAuthStore()
  const { selected, setSelected } = useBranchStore()
  useEffect(() => {
    if (!token) return
    api
      .post(
        '/graphql',
        // Their role's teams in the active company plus their own team from an invite.
        { query: `query { myTeams { id name code } canAddTeam }` },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      .then(res => {
        const list: Branch[] = res.data?.data?.myTeams ?? []
        setBranches(list)
        setCanAdd(!!res.data?.data?.canAddTeam)
        // Always exactly one team: keep the saved one if still assigned, else the first.
        const live = list.find(b => b.id === selected?.id)
        const next = live ?? list[0] ?? null
        if (next?.id !== selected?.id) return pickTeam(next)
        if (next && (next.name !== selected?.name || next.code !== selected?.code)) setSelected(next)
      })
      .catch(() => {})
  }, [token])
  // Data is loaded per team, so switching reloads the page (like switching company).
  const pickTeam = (b: Branch | null) => {
    setSelected(b)
    setTimeout(() => window.location.reload(), 50)
  }
  // A new team in the active company; you join it and switch to it.
  const addTeam = async () => {
    const name = newName.trim()
    if (!name) return
    setAdding(true); setAddError(null)
    try {
      const res = await api.post('/graphql', {
        query: `mutation($name: String!) { createBranch(name: $name) { id name code } }`,
        variables: { name },
      }, { headers: { Authorization: `Bearer ${token}` } })
      if (res.data?.errors) throw new Error(res.data.errors[0]?.message)
      setNewName('')
      pickTeam(res.data.data.createBranch)
    } catch (e: any) {
      setAddError(e.message ?? t('team.addFailed'))
    } finally {
      setAdding(false)
    }
  }
  // Nothing to pick or add (platform admin outside the company, or no team assigned yet).
  if (branches.length === 0 && !canAdd) return null
  return (
    <Popover>
      <PopoverButton
        className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/60 text-sm font-medium transition-colors"
      >
        <GitBranch className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline text-xs">{selected?.name ?? t('team.label')}</span>
      </PopoverButton>
      <PopoverPanel transition anchor="bottom end" className={cn(panelCls, "w-52")}>
        {({ close }) => (
          <>
            <p className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">{t('team.label')}</p>
            {branches.map(b => {
              const isActive = selected?.id === b.id
              return (
                <button
                  key={b.id}
                  onClick={() => { close(); if (!isActive) pickTeam(b) }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent transition-colors"
                >
                  <Check className={cn('w-3.5 h-3.5 shrink-0 text-primary', isActive ? 'opacity-100' : 'opacity-0')} />
                  <span className="flex-1 text-left">{b.name}</span>
                  {b.code && <span className="text-xs font-mono text-muted-foreground">{b.code}</span>}
                </button>
              )
            })}
            {canAdd && (
              <form
                onSubmit={e => { e.preventDefault(); addTeam() }}
                className="mt-1 border-t border-border/50 pt-1.5 px-1"
              >
                <div className="flex items-center gap-1">
                  <input
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    maxLength={100}
                    placeholder={t('team.new')}
                    aria-label={t('team.newName')}
                    className="flex-1 min-w-0 h-7 px-2 rounded-md border border-input bg-background/70 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ring"
                  />
                  <button
                    type="submit"
                    disabled={adding || !newName.trim()}
                    aria-label={t('team.add')}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  >
                    {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {addError && <p className="mt-1 px-1 text-[11px] text-destructive">{addError}</p>}
              </form>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  )
}
function NIcon({ type }: { type: string }) {
  if (type === 'success') return <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
  if (type === 'warning') return <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
  if (type === 'error')   return <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
  return <Info className="w-4 h-4 text-info shrink-0 mt-0.5" />
}
type FilterTab = 'unread' | 'read' | 'archived' | 'all'
function Notifications() {
  const { t } = useTranslation()
  const { token } = useAuthStore()
  const { items, unreadCount, setItems, addItem, markRead, markAllRead, archive, unarchive } = useNotificationStore()
  const [filter, setFilter] = useState<FilterTab>('unread')
  const [loading, setLoading] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const load = React.useCallback(async (f: FilterTab = filter) => {
    if (!token) return
    setLoading(true)
    try {
      const res = await api.post('/graphql',
        { query: NOTIFICATIONS_QUERY, variables: { filter: f, limit: 50, offset: 0 } },
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (res.data.errors) return
      setItems(res.data.data?.myNotifications ?? [])
    } finally { setLoading(false) }
  }, [token, filter, setItems])
  useEffect(() => { load(filter) }, [filter, token])
  useEffect(() => {
    if (!token) return
    const WS_URL = apiUrl()
      .replace(/^http/, 'ws') + '/graphql'
    const ws = new WebSocket(WS_URL, 'graphql-transport-ws')
    wsRef.current = ws
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'connection_init', payload: { Authorization: `Bearer ${token}` } }))
    }
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.type === 'connection_ack') {
        ws.send(JSON.stringify({ id: '1', type: 'subscribe', payload: { query: NOTIFICATION_SUBSCRIPTION } }))
      }
      if (msg.type === 'next' && msg.payload?.data?.notificationReceived) {
        addItem(msg.payload.data.notificationReceived)
      }
    }
    return () => { ws.close(); wsRef.current = null }
  }, [token, addItem])
  const gqlMut = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }, { headers: { Authorization: `Bearer ${token}` } })
  const handleMarkRead = async (id: string) => {
    markRead(id)
    await gqlMut(MARK_READ_MUT, { id })
  }
  const handleMarkAllRead = async () => {
    markAllRead()
    await gqlMut(MARK_ALL_READ_MUT)
  }
  const handleArchive = async (id: string) => {
    archive(id)
    await gqlMut(ARCHIVE_MUT, { id })
  }
  const handleUnarchive = async (id: string) => {
    unarchive(id)
    await gqlMut(UNARCHIVE_MUT, { id })
  }
  const visible = useMemo(() => {
    if (filter === 'unread')   return items.filter(n => !n.is_read && !n.is_archived)
    if (filter === 'read')     return items.filter(n => n.is_read  && !n.is_archived)
    if (filter === 'archived') return items.filter(n => n.is_archived)
    return items.filter(n => !n.is_archived)
  }, [items, filter])
  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'unread',   label: t('notifications.unread')   },
    { id: 'read',     label: t('notifications.read')     },
    { id: 'archived', label: t('notifications.archived') },
    { id: 'all',      label: t('notifications.all')      },
  ]
  return (
    <Popover>
      {({ open }) => (<>
      <PopoverButton aria-label={t('notifications.title')} className={cn(iconBtn, "relative")} onClick={() => { if (!open) load(filter) }}>
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </PopoverButton>
      <PopoverPanel transition anchor="bottom end" className={cn(panelCls, "w-96 p-0")}>
        {}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{t('notifications.title')}</span>
            {unreadCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground px-1">
                {unreadCount}
              </span>
            )}
          </div>
          {filter === 'unread' && unreadCount > 0 && (
            <button onClick={handleMarkAllRead} className="text-xs text-primary hover:underline">
              {t('notifications.markAllRead')}
            </button>
          )}
        </div>
        {}
        <div className="flex border-b border-border">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={cn(
                'flex-1 py-2 text-xs font-medium transition-colors',
                filter === t.id
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {}
        <div className="max-h-80 overflow-y-auto divide-y divide-border/50">
          {loading ? (
            <div className="py-10 flex justify-center">
              <svg className="w-5 h-5 animate-spin text-muted-foreground" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/>
              </svg>
            </div>
          ) : visible.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
              {filter === 'unread'   ? t('notifications.emptyUnread') :
               filter === 'archived' ? t('notifications.emptyArchived') :
               t('notifications.empty')}
            </div>
          ) : (
            visible.map(n => (
              <NotificationRow
                key={n.id}
                n={n}
                filter={filter}
                onMarkRead={handleMarkRead}
                onArchive={handleArchive}
                onUnarchive={handleUnarchive}
              />
            ))
          )}
        </div>
        {}
        <div className="border-t border-border px-4 py-2.5 flex justify-center">
          <button
            onClick={() => { setFilter('all'); load('all') }}
            className="text-xs text-primary hover:underline"
          >
            {t('notifications.viewAll')}
          </button>
        </div>
      </PopoverPanel>
      </>)}
    </Popover>
  )
}
function NotificationRow({
  n, filter, onMarkRead, onArchive, onUnarchive,
}: {
  n: NotificationItem
  filter: FilterTab
  onMarkRead:  (id: string) => void
  onArchive:   (id: string) => void
  onUnarchive: (id: string) => void
}) {
  const { t } = useTranslation()
  const inner = (
    <div className={cn(
      "flex gap-3 px-4 py-3 hover:bg-muted/40 transition-colors group cursor-pointer",
      !n.is_read && "bg-primary/5",
    )}>
      <NIcon type={n.type} />
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm leading-tight", !n.is_read && "font-medium")}>{n.title}</p>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
        <div className="flex items-center gap-2 mt-1">
          <p className="text-[10px] text-muted-foreground/60">{relativeTime(n.created_at)}</p>
          {n.url && (
            <span className="text-[10px] text-primary/60 flex items-center gap-0.5">
              <ExternalLink className="w-2.5 h-2.5" /> {t('notifications.open')}
            </span>
          )}
        </div>
      </div>
      {}
      <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        {!n.is_read && !n.is_archived && (
          <button
            onClick={e => { e.preventDefault(); e.stopPropagation(); onMarkRead(n.id) }}
            title={t('notifications.markRead')} aria-label={t('notifications.markRead')}
            className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
          >
            <Check className="w-3 h-3" />
          </button>
        )}
        {!n.is_archived ? (
          <button
            onClick={e => { e.preventDefault(); e.stopPropagation(); onArchive(n.id) }}
            title={t('notifications.archive')} aria-label={t('notifications.archive')}
            className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
          >
            <Archive className="w-3 h-3" />
          </button>
        ) : (
          <button
            onClick={e => { e.preventDefault(); e.stopPropagation(); onUnarchive(n.id) }}
            title={t('notifications.unarchive')} aria-label={t('notifications.unarchive')}
            className="p-0.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
          >
            <ArchiveRestore className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  )
  if (n.url) {
    return (
      <a href={n.url} onClick={() => { if (!n.is_read) onMarkRead(n.id) }}>
        {inner}
      </a>
    )
  }
  return (
    <div onClick={() => { if (!n.is_read) onMarkRead(n.id) }}>
      {inner}
    </div>
  )
}
function DarkModeToggle() {
  const { t } = useTranslation()
  const [dark, setDark] = useState(false)
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"))
  }, [])
  const toggle = () => {
    const isDark = document.documentElement.classList.toggle("dark")
    setDark(isDark)
    localStorage.setItem("theme", isDark ? "dark" : "light")
  }
  return (
    <button onClick={toggle} title={dark ? t('shell.toLight') : t('shell.toDark')} aria-label={dark ? t('shell.toLight') : t('shell.toDark')} className={iconBtn}>
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  )
}
function AppSwitcher() {
  const { t } = useTranslation()
  const [apps, setApps] = useState<any[]>([])
  const { token } = useAuthStore()
  useEffect(() => {
    if (!token) return
    api.post('/graphql', {
      query: `query { myApps { id name domain icon } }`
    }, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => setApps(res.data?.data?.myApps ?? []))
  }, [token])
  // Only the apps this account signed up for; with just one there is nothing to switch to.
  if (apps.length < 2) return null
  return (
    <Popover>
      <PopoverButton className={iconBtn} title={t('shell.apps')} aria-label={t('shell.apps')}>
        <LayoutGrid className="w-4 h-4" />
      </PopoverButton>
      <PopoverPanel transition anchor="bottom end" className={cn(panelCls, "w-64 p-3")}>
        {({ close }) => (<>
        <p className="px-1 pb-2 text-xs font-semibold text-muted-foreground">{t('shell.apps')}</p>
        <div className="grid grid-cols-3 gap-1">
          {apps.map(app => {
            // Groups live on subdomains; a single-use hand-off code signs the app's page in. On the shop network every app is on this one address.
            const { protocol, port } = window.location
            // Only a bare subdomain label may go into the hostname.
            const origin = !SHOP_NETWORK && /^[a-z0-9-]+$/i.test(app.domain ?? '')
              ? `${protocol}//${appHost(app.domain, import.meta.env.PUBLIC_APP_DOMAIN || 'localhost')}${port ? `:${port}` : ''}`
              : null
            const AppIcon = app.icon ? (LucideIcons as any)[lucideName(app.icon)] || LucideIcons.Box : LucideIcons.Box
            return (
              <a
                key={app.id}
                href={origin ?? "#"}
                onClick={async (e) => {
                  e.preventDefault()
                  close()
                  if (!token) return
                  try {
                    const res = await api.post('/graphql', {
                      query: 'mutation($g: String!) { switchMyApp(group_id: $g) }', variables: { g: app.id },
                    }, { headers: { Authorization: `Bearer ${token}` } })
                    if (res.data?.errors) throw new Error(res.data.errors[0]?.message)
                    // The switch follows every session, so this tab moves to the app rather than opening a second one.
                    window.location.href = origin ? await authHandoffUrl(origin, token) : '/'
                  } catch (err: any) {
                    alert(err?.message || t('shell.switchAppsFailed'))
                  }
                }}
                className="flex flex-col items-center gap-1.5 rounded-lg p-2.5 hover:bg-accent transition-colors text-center group"
              >
                <AppIcon className="w-6 h-6 text-foreground/80 group-hover:text-foreground transition-colors" />
                <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors leading-tight">{app.name}</span>
              </a>
            )
          })}
        </div>
        </>)}
      </PopoverPanel>
    </Popover>
  )
}
export function HeaderToolbar({ subdomain = "", onToggleAi }: { subdomain?: string; onToggleAi?: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <GlobalSearch subdomain={subdomain} onToggleAi={onToggleAi} />
      <div className="w-px h-5 bg-border mx-1" />
      <OrgSwitcher />
      <BranchFilterGate />
      <Notifications />
      <DarkModeToggle />
      <AppSwitcher />
    </div>
  )
}
