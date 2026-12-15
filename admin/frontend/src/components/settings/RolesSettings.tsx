import { useState, useEffect, useCallback } from 'react';
import { Loader2, Shield, Check } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { Checkbox, Select } from '@headlessui/react';
import { checkboxCls, checkIconCls, inputCls } from '@tracker/ui/lib/ui.ts';
import { GroupsPanel } from './roles/GroupsPanel';
import { PermissionsPanel } from './roles/PermissionsPanel';
import { RolesPanel } from './roles/RolesPanel';
import type { Group } from './roles/types';
const gql = (query: string, variables?: any) =>
  api.post('/graphql', { query, variables }).then(r => {
    if (r.data.errors) console.error('[GraphQL errors]', r.data.errors);
    return r.data.data;
  });
type Role   = { id: string; name: string; permission_group_id?: string | null };
type Route  = { id: string; name: string; route_path: string | null; sort_order: number | null; parent_id: string | null; is_active: boolean };
type Access = { route_id: string; can_create: boolean; can_read: boolean; can_update: boolean; can_delete: boolean; can_archive: boolean; is_paid: boolean };
type Tab    = 'roles' | 'permissions' | 'matrix';
const FLAGS: { key: keyof Omit<Access, 'route_id'>; label: string }[] = [
  { key: 'can_read',    label: 'Read' },
  { key: 'can_create',  label: 'Add' },
  { key: 'can_update',  label: 'Edit' },
  { key: 'can_archive', label: 'Archive' },
  { key: 'can_delete',  label: 'Delete' },
  { key: 'is_paid',     label: 'Paid' },
];
const PREFIXES = [
  ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'],
  ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
  ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
];
function buildTree(routes: Route[]) {
  const result: (Route & { depth: number; index: number })[] = [];
  const counters: Record<string, number> = {};
  function walk(parentId: string | null, depth: number) {
    routes
      .filter(r => r.parent_id === parentId)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .forEach(r => {
        const key = `${depth}-${parentId ?? 'root'}`;
        const idx = counters[key] ?? 0;
        counters[key] = idx + 1;
        result.push({ ...r, depth, index: idx });
        walk(r.id, depth + 1);
      });
  }
  walk(null, 0);
  return result;
}
function getPrefix(depth: number, index: number) {
  const row = PREFIXES[Math.min(depth, PREFIXES.length - 1)];
  return `${row[index] ?? index + 1}.`;
}
const TABS: { id: Tab; label: string; desc: string }[] = [
  { id: 'roles',       label: 'Roles',         desc: 'Manage roles and assign permissions' },
  { id: 'permissions', label: 'Permissions',    desc: 'Manage permission definitions' },
  { id: 'matrix',      label: 'Access Matrix',  desc: 'Configure page-level access per role & permission' },
];
export function RolesSettings({ scope = 'security' }: { scope?: 'security' | 'profile' }) {
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [tab, setTab]                     = useState<Tab>('roles');
  const [matrixRole, setMatrixRole]       = useState('');
  const [matrixPermission, setMatrixPermission] = useState('');
  const [roles, setRoles]           = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<{ id: string; name: string; permission_group_id?: string | null }[]>([]);
  const [routes, setRoutes]         = useState<Route[]>([]);
  const [access, setAccess]         = useState<Access[]>([]);
  const [loadingRoutes, setLoadingRoutes]   = useState(false);
  const [loadingAccess, setLoadingAccess]   = useState(false);
  const [saving, setSaving]         = useState<string | null>(null);
  const queryPrefix    = scope === 'profile' ? 'profile'  : 'security';
  const QueryPerms     = `${queryPrefix}Permissions`;
  const QueryRoles     = `${queryPrefix}Roles`;
  const QueryRoutes    = `${queryPrefix}Routes`;
  const QueryAccess    = `${queryPrefix}AccessPermissions`;
  const UpsertAccessMut = scope === 'profile' ? 'upsertProfileAccessPermission' : 'upsertAccessPermission';
  useEffect(() => {
    if (!selectedGroup) {
      setRoles([]); setPermissions([]); setRoutes([]);
      setMatrixRole(''); setMatrixPermission('');
      return;
    }
    setMatrixRole(''); setMatrixPermission('');
    Promise.all([
      gql(`query { ${QueryPerms} { id name${scope === 'security' ? ' permission_group_id' : ''} } }`),
      gql(`query($gid:String) { ${QueryRoles}(group_id:$gid) { id name${scope === 'security' ? ' permission_group_id' : ''} } }`, { gid: selectedGroup.id }),
    ]).then(([pd, rd]: any[]) => {
      setPermissions(pd?.[QueryPerms] ?? []);
      setRoles(rd?.[QueryRoles] ?? []);
    });
    setLoadingRoutes(true);
    gql(`query($gid:String){${QueryRoutes}(group_id:$gid){id name route_path sort_order parent_id is_active}}`, { gid: selectedGroup.id })
      .then((d: any) => { setRoutes(d?.[QueryRoutes] ?? []); setLoadingRoutes(false); });
  }, [selectedGroup?.id, scope]);
  const loadAccess = useCallback(() => {
    if (!matrixPermission) { setAccess([]); return; }
    setLoadingAccess(true);
    gql(`query($pid:String!){${QueryAccess}(permission_id:$pid){route_id can_create can_read can_update can_delete can_archive is_paid}}`, { pid: matrixPermission })
      .then((d: any) => {
        setAccess((d?.[QueryAccess] ?? []).map((a: any) => ({
          ...a,
          can_create: !!a.can_create, can_read: !!a.can_read, can_update: !!a.can_update,
          can_delete: !!a.can_delete, can_archive: !!a.can_archive, is_paid: !!a.is_paid,
        })));
        setLoadingAccess(false);
      })
      .catch(() => { setAccess([]); setLoadingAccess(false); });
  }, [matrixPermission, QueryAccess]);
  useEffect(() => { loadAccess(); }, [loadAccess]);
  const getAccess = (route_id: string): Access =>
    access.find(a => a.route_id === route_id) ??
    { route_id, can_create: false, can_read: false, can_update: false, can_delete: false, can_archive: false, is_paid: false };
  const toggle = async (route_id: string, flag: keyof Omit<Access, 'route_id'>) => {
    if (!matrixPermission) return;
    const key = `${route_id}-${flag}`;
    setSaving(key);
    const cur = getAccess(route_id);
    const updated = { ...cur, [flag]: !cur[flag] };
    try {
      await gql(
        `mutation($permission_id:String!,$route_id:String!,$can_create:Boolean,$can_read:Boolean,$can_update:Boolean,$can_delete:Boolean,$can_archive:Boolean,$is_paid:Boolean){${UpsertAccessMut}(permission_id:$permission_id,route_id:$route_id,can_create:$can_create,can_read:$can_read,can_update:$can_update,can_delete:$can_delete,can_archive:$can_archive,is_paid:$is_paid){route_id}}`,
        { permission_id: matrixPermission, ...updated }
      );
      setAccess(prev => [...prev.filter(a => a.route_id !== route_id), updated]);
    } catch { loadAccess(); }
    setSaving(null);
  };
  const tree = buildTree(routes);
  const matrixGroup = roles.find(r => r.id === matrixRole)?.permission_group_id;
  return (
    <div className="h-full flex min-h-0 text-foreground">
      {}
      <aside className="w-60 shrink-0 border-r border-border flex flex-col">
        <div className="px-4 py-3.5 border-b border-border shrink-0">
          <h3 className="text-sm font-semibold text-foreground">Groups</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Select to configure</p>
        </div>
        <div className="flex-1 overflow-y-auto p-3 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
          <GroupsPanel
            selected={selectedGroup}
            onSelect={g => { setSelectedGroup(g); setTab('roles'); }}
          />
        </div>
      </aside>
      {}
      <div className="flex-1 flex flex-col min-h-0 min-w-0">
        {!selectedGroup ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
            <div className="w-14 h-14 rounded-2xl bg-muted/30 flex items-center justify-center">
              <Shield className="w-7 h-7 opacity-20" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">Select a group</p>
              <p className="text-xs mt-1 opacity-60">Choose a group from the left to manage its roles and permissions</p>
            </div>
          </div>
        ) : (
          <>
            {}
            <div className="shrink-0 border-b border-border">
              <div className="px-5 pt-4 pb-0">
                <div className="flex items-end justify-between">
                  <div>
                    <h2 className="text-base font-bold text-foreground">{selectedGroup.name}</h2>
                    {(selectedGroup as any).domain && (
                      <p className="text-xs text-muted-foreground mt-0.5">{(selectedGroup as any).domain}.localhost</p>
                    )}
                  </div>
                  {}
                  <div className="flex gap-0 self-end">
                    {TABS.map(t => (
                      <button
                        key={t.id}
                        onClick={() => setTab(t.id)}
                        className={[
                          'px-4 py-2.5 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
                          tab === t.id
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border',
                        ].join(' ')}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            {}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-5 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
              {tab === 'roles' && <RolesPanel group={selectedGroup} scope={scope} />}
              {tab === 'permissions' && (
                <div className="max-w-md space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Permissions</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Define access levels and group them. Limit a role to one group in the Roles tab.
                    </p>
                  </div>
                  <PermissionsPanel scope={scope} />
                </div>
              )}
              {tab === 'matrix' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Access Matrix</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Pick a role and permission to configure which pages it can access — and with what actions.
                    </p>
                  </div>
                  {}
                  <div className="grid grid-cols-2 gap-4 max-w-xl">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Role <span className="text-destructive">*</span>
                      </label>
                      <Select
                        value={matrixRole}
                        onChange={e => { setMatrixRole(e.target.value); setMatrixPermission(''); }}
                        className={inputCls}
                      >
                        <option value="" disabled>Select a role…</option>
                        {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Permission <span className="text-destructive">*</span>
                      </label>
                      <Select
                        value={matrixPermission}
                        onChange={e => setMatrixPermission(e.target.value)}
                        disabled={!matrixRole}
                        className={inputCls}
                      >
                        <option value="" disabled>Select a permission…</option>
                        {permissions.filter(p => !matrixGroup || p.permission_group_id === matrixGroup).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </Select>
                    </div>
                  </div>
                  {}
                  {matrixRole && matrixPermission ? (
                    <div className="rounded-xl overflow-hidden border border-border shadow-sm min-w-[640px]">
                      <div className="grid bg-muted/50 border-b border-border" style={{ gridTemplateColumns: '1fr repeat(6, 72px)' }}>
                        <div className="px-4 py-3 text-xs font-semibold text-muted-foreground">Page</div>
                        {FLAGS.map(f => (
                          <div key={f.key} className="py-3 text-xs font-semibold text-muted-foreground text-center">{f.label}</div>
                        ))}
                      </div>
                      {loadingRoutes ? (
                        <div className="flex justify-center py-12 bg-card"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                      ) : tree.length === 0 ? (
                        <div className="px-4 py-10 text-center text-sm text-muted-foreground bg-card">No pages found for this group.</div>
                      ) : tree.map(r => {
                        const a = getAccess(r.id);
                        const isParent = tree.some(t => t.parent_id === r.id);
                        const prefix = getPrefix(r.depth, r.index);
                        const parentRoute = r.parent_id ? tree.find(t => t.id === r.parent_id) : null;
                        const parentRead  = parentRoute ? !!getAccess(parentRoute.id).can_read : true;
                        return (
                          <div
                            key={r.id}
                            className={`grid border-b border-border/50 last:border-0 transition-colors ${isParent ? 'bg-muted/30 hover:bg-muted/50' : 'bg-card hover:bg-muted/20'}`}
                            style={{ gridTemplateColumns: '1fr repeat(6, 72px)' }}
                          >
                            <div className="px-4 py-2.5 flex items-center" style={{ paddingLeft: `${16 + r.depth * 20}px` }}>
                              <span className={`text-sm ${isParent ? 'font-semibold' : 'text-muted-foreground'}`}>
                                {prefix} {r.name}
                              </span>
                            </div>
                            {FLAGS.map(f => {
                              const key = `${r.id}-${f.key}`;
                              if (isParent && f.key !== 'can_read' && f.key !== 'is_paid')
                                return <div key={f.key} className="flex items-center justify-center py-2.5"><span className="text-muted-foreground/30 text-xs">—</span></div>;
                              if (!isParent && !parentRead && f.key !== 'can_read')
                                return <div key={f.key} className="flex items-center justify-center py-2.5"><span className="text-muted-foreground/30 text-xs">—</span></div>;
                              return (
                                <div key={f.key} className="flex items-center justify-center py-2.5">
                                  {saving === key
                                    ? <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                    : <Checkbox checked={!!a[f.key]} disabled={!matrixPermission || loadingAccess} onChange={() => toggle(r.id, f.key)} aria-label={`${f.key.replace('can_', '')} ${r.name}`} className={checkboxCls}><Check className={checkIconCls} /></Checkbox>
                                  }
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                      <Shield className="w-10 h-10 opacity-10" />
                      <p className="text-sm">Select a role and permission above to configure access.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}