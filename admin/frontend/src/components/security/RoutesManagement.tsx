import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus, Trash2, ToggleLeft, ToggleRight,
  FolderOpen, FileText, Route, Loader2,
} from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { DataTable, type ColumnDef, type TablePermission } from '@tracker/ui/components/utils/table.tsx';
import { Select } from '@headlessui/react';
import { inputCls } from '@tracker/ui/lib/ui.ts';
import { cn } from '@tracker/ui/lib/utils.ts';
const gql = (query: string, variables?: any) =>
  api.post('/graphql', { query, variables }).then(r => {
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
  });
type Scope = 'security' | 'profile';
export type RouteRow = {
  id: string;
  group_id: string | null;
  parent_id: string | null;
  name: string | null;
  route_path: string | null;
  route_code: string | null;
  icon: string | null;
  sort_order: number | null;
  is_active: boolean;
  _depth?: number;
  [key: string]: unknown;
};
type Group = { id: string; name: string };
const OPS = {
  security: { query: 'securityRoutes', create: 'createSecurityRoute', update: 'updateSecurityRoute', delete: 'deleteSecurityRoute' },
  profile:  { query: 'profileRoutes',  create: 'createProfileRoute',  update: 'updateProfileRoute',  delete: 'deleteProfileRoute'  },
} as const;
function flattenTree(rows: RouteRow[]): RouteRow[] {
  const map = new Map<string, RouteRow & { _children: RouteRow[] }>();
  const roots: (RouteRow & { _children: RouteRow[] })[] = [];
  const sorted = [...rows].sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
  for (const r of sorted) map.set(r.id, { ...r, _depth: 0, _children: [] });
  for (const r of sorted) {
    const node = map.get(r.id)!;
    if (r.parent_id && map.has(r.parent_id)) {
      const parent = map.get(r.parent_id)!;
      node._depth = (parent._depth ?? 0) + 1;
      parent._children.push(node);
    } else {
      roots.push(node);
    }
  }
  const flat: RouteRow[] = [];
  function walk(nodes: (RouteRow & { _children: RouteRow[] })[]) {
    for (const n of nodes) {
      const { _children, ...rest } = n;
      flat.push(rest as RouteRow);
      walk(_children as (RouteRow & { _children: RouteRow[] })[]);
    }
  }
  walk(roots);
  return flat;
}
function useDebounce<T extends (...args: any[]) => any>(fn: T, delay: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  return useCallback((...args: Parameters<T>) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => fnRef.current(...args), delay);
  }, [delay]);
}
export function RoutesManagement() {
  const [scope, setScope]       = useState<Scope>('security');
  const [groups, setGroups]     = useState<Group[]>([]);
  const [groupId, setGroupId]   = useState('');
  const [rows, setRows]         = useState<RouteRow[]>([]);
  const [loading, setLoading]   = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving]     = useState<Set<string>>(new Set());
  const ops = OPS[scope];
  useEffect(() => {
    gql('query{securityGroups{id name}}').then((d: any) => {
      const g: Group[] = (d?.securityGroups ?? []).map((x: any) => ({ id: String(x.id), name: x.name }));
      setGroups(g);
      if (g.length && !groupId) setGroupId(String(g[0].id));
    });
  }, []);
  const loadRoutes = useCallback(async () => {
    if (!groupId) return;
    setLoading(true);
    try {
      const d = await gql(
        `query($gid:String){${ops.query}(group_id:$gid){id group_id parent_id name route_path route_code icon sort_order is_active}}`,
        { gid: groupId },
      );
      setRows(flattenTree(d?.[ops.query] ?? []));
    } finally { setLoading(false); }
  }, [groupId, ops.query]);
  useEffect(() => { loadRoutes(); }, [loadRoutes]);
  const persistChange = useCallback(async (id: string, key: string, value: unknown) => {
    setSaving(prev => new Set(prev).add(id));
    try {
      const type = key === 'sort_order' ? 'Int' : key === 'is_active' ? 'Boolean' : 'String';
      await gql(
        `mutation($id:String!,$val:${type}){${ops.update}(id:$id,${key}:$val){id}}`,
        { id, val: value === '' ? null : value },
      );
    } catch (e) {
      console.error('[route update]', e);
    } finally {
      setSaving(prev => { const s = new Set(prev); s.delete(id); return s; });
    }
  }, [ops.update]);
  const debouncedPersist = useDebounce(persistChange, 500);
  const handleCellChange = useCallback((rowIdx: number, key: string, value: unknown) => {
    const row = rows[rowIdx];
    if (!row) return;
    setRows(prev => {
      const next = [...prev];
      next[rowIdx] = { ...next[rowIdx], [key]: value };
      return next;
    });
    if (key === 'is_active' || key === 'parent_id') {
      persistChange(row.id, key, value === '' ? null : value);
    } else {
      const coerced = key === 'sort_order' ? (value === '' ? null : Number(value)) : value;
      debouncedPersist(row.id, key, coerced);
    }
  }, [rows, persistChange, debouncedPersist]);
  const addRow = async () => {
    if (!groupId) return;
    setCreating(true);
    try {
      const nextOrder = rows.length + 1;
      const d = await gql(
        `mutation($gid:String!,$name:String!,$sort_order:Int){
          ${ops.create}(group_id:$gid,name:$name,sort_order:$sort_order){
            id group_id parent_id name route_path route_code icon sort_order is_active
          }
        }`,
        { gid: groupId, name: 'New Route', sort_order: nextOrder },
      );
      const created = d?.[ops.create];
      if (created) setRows(prev => [...prev, { ...created, _depth: 0 }]);
    } finally { setCreating(false); }
  };
  const deleteRow = async (row: RouteRow) => {
    if (!confirm(`Delete "${row.name ?? 'this route'}"?\nAll access permissions linked to it will be removed.`)) return;
    await gql(`mutation($id:String!){${ops.delete}(id:$id)}`, { id: row.id });
    setRows(prev => prev.filter(r => r.id !== row.id));
  };
  const parentOptions = [
    { label: '— Top level —', value: '' },
    ...rows.filter(r => !r.parent_id).map(r => ({ label: r.name ?? r.id, value: r.id })),
  ];
  const permission: TablePermission = {
    can_create: true, can_read: true, can_update: true, can_delete: true, can_archive: false,
  };
  const columns: ColumnDef<RouteRow>[] = [
    {
      key: 'name',
      title: 'Name',
      width: '200px',
      inputType: 'text',         
      render: (v, row) => (      
        <div
          className="flex items-center gap-1.5 min-w-0"
          style={{ paddingLeft: `${(row._depth as number ?? 0) * 16}px` }}
        >
          {saving.has(row.id as string) && (
            <Loader2 className="w-3 h-3 animate-spin text-primary shrink-0" />
          )}
          {!row.parent_id
            ? <FolderOpen className="w-3.5 h-3.5 text-primary/60 shrink-0" />
            : <FileText   className="w-3 h-3 text-muted-foreground/50 shrink-0" />
          }
          <span className={cn(
            'text-sm truncate',
            !row.parent_id ? 'font-semibold' : 'text-muted-foreground',
            !row.is_active && 'line-through opacity-50',
          )}>
            {String(v ?? '—')}
          </span>
        </div>
      ),
    },
    {
      key: 'route_path',
      title: 'Path',
      width: '1fr',
      inputType: 'text',
      render: (v) => (
        <span className="text-xs font-mono text-muted-foreground truncate block">
          {String(v ?? '—')}
        </span>
      ),
    },
    {
      key: 'route_code',
      title: 'Code',
      width: '120px',
      inputType: 'text',
      render: (v) => v
        ? <span className="text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded-md text-muted-foreground">{String(v)}</span>
        : <span className="text-muted-foreground/30 text-xs">—</span>,
    },
    {
      key: 'icon',
      title: 'Icon',
      width: '90px',
      inputType: 'text',
      render: (v) => (
        <span className="text-xs text-muted-foreground/60">{String(v ?? '—')}</span>
      ),
    },
    {
      key: 'sort_order',
      title: 'Order',
      width: '70px',
      inputType: 'number',
      align: 'center',
      render: (v) => (
        <span className="text-xs text-muted-foreground">{v != null ? String(v) : '—'}</span>
      ),
    },
    {
      key: 'parent_id',
      title: 'Parent',
      width: '140px',
      readOnly: true,            
      render: (_v, row, onCellChange) => (
        <select
          value={String(row.parent_id ?? '')}
          onChange={e => onCellChange?.('parent_id', e.target.value || null)}
          className="w-full px-1.5 py-1 text-xs bg-background border border-border rounded-md outline-none focus:border-primary focus:ring-1 focus:ring-primary/50 text-muted-foreground"
        >
          {parentOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      ),
    },
    {
      key: 'is_active',
      title: 'Active',
      width: '70px',
      align: 'center',
      readOnly: true,
      render: (v, _row, onCellChange) => (
        <button
          onClick={() => onCellChange?.('is_active', !v)}
          className="flex justify-center w-full"
          title={v ? 'Deactivate' : 'Activate'}
        >
          {v
            ? <ToggleRight className="w-5 h-5 text-success hover:text-success/75" />
            : <ToggleLeft  className="w-5 h-5 text-muted-foreground hover:text-muted-foreground/75" />
          }
        </button>
      ),
    },
    {
      key: '_actions',
      title: '',
      width: '44px',
      sortable: false,
      readOnly: true,
      render: (_v, row) => (
        <button
          onClick={() => deleteRow(row)}
          className="p-1 text-muted-foreground hover:text-destructive rounded-md transition-colors opacity-0 group-hover:opacity-100"
          title="Delete route"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      ),
    },
  ];
  return (
    <div className="h-full flex flex-col p-6">
      <DataTable<RouteRow>
        key={`${scope}-${groupId}`}
        type="excel"
        title={
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-primary shrink-0" />
            <span className="font-semibold text-base leading-none">Routes</span>
            {}
            <div className="flex rounded-md border border-border overflow-hidden ml-1">
              {(['security', 'profile'] as Scope[]).map(s => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={cn(
                    'px-2.5 py-1 text-xs font-medium transition-colors leading-none',
                    scope === s
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
                  )}
                >
                  {s === 'security' ? 'Security' : 'Profile'}
                </button>
              ))}
            </div>
            {}
            <Select value={groupId} onChange={e => setGroupId(e.target.value)} aria-label="Group" className={cn(inputCls, 'w-36 h-7 px-2 text-xs')}>
              <option value="" disabled>Select group…</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </Select>
          </div>
        }
        detail={undefined}
        data={rows}
        columns={columns}
        permission={permission}
        loading={loading}
        emptyText="No routes yet. Click 'Add Route' to create one."
        pagination={[true, 25]}
        search={true}
        checkbox={false}
        column_hide={['id', 'group_id', '_depth']}
        toolbar={[
          { selection: 'is_active', title: 'Active', variant: 'text', type: 'single' },
        ]}
        toolkit={[
          {
            title: creating ? 'Adding…' : 'Add Route',
            icon: 'plus',
            action: {
              type: 'function',
              fn: async () => { if (!creating && groupId) await addRow(); },
            },
          },
        ]}
        onCellChange={handleCellChange}
        className="flex-1"
      />
    </div>
  );
}