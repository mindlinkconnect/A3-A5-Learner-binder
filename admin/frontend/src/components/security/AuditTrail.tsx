import { useState, useEffect, useCallback } from 'react';
import { ExternalLink } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { DataTable, type ColumnDef, type TablePermission } from '@tracker/ui/components/utils/table.tsx';
import { format, parseISO, isValid } from 'date-fns';
const gql = (query: string, variables?: any) =>
  api.post('/graphql', { query, variables }).then(r => {
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
  });
const AUDIT_QUERY = `
  query($limit:Int,$offset:Int,$action:String,$entity:String){
    auditLogs(limit:$limit,offset:$offset,action:$action,entity:$entity){
      id actor_name action entity entity_id
      target_label route_path changes ip_address created_at
    }
    auditLogsCount(action:$action,entity:$entity)
  }
`;
type AuditRow = {
  id:           string;
  actor_name:   string;
  action:       string;
  entity:       string;
  entity_id:    string | null;
  target_label: string;
  route_path:   string | null;
  changes:      string | null;   
  ip_address:   string | null;
  created_at:   string;
  [key: string]: unknown;
};
type ChangeLine = { field: string; before?: string; after?: string };
const humanizeField = (key: string) =>
  key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const formatValue = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return 'None';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
};
function parseChanges(raw: string | null): ChangeLine[] {
  if (!raw) return [];
  try {
    let parsed = JSON.parse(raw);
    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    const { before = null, after = null } = parsed as {
      before?: Record<string, unknown> | null;
      after?:  Record<string, unknown> | null;
    };
    const keys = Array.from(new Set([
      ...Object.keys(before ?? {}),
      ...Object.keys(after ?? {}),
    ]));
    return keys.map(k => ({
      field:  humanizeField(k),
      before: before ? formatValue(before[k]) : undefined,
      after:  after  ? formatValue(after[k])  : undefined,
    }));
  } catch {
    return [];
  }
}
const ACTION_STYLES: Record<string, string> = {
  create:  'bg-success/10 text-success border-success/20',
  update:  'bg-info/10 text-info border-info/20',
  delete:  'bg-destructive/10 text-destructive border-destructive/20',
  archive: 'bg-warning/10 text-warning border-warning/20',
};
const ENTITY_PALETTE = [
  'bg-lilac/10 text-lilac',
  'bg-info/10 text-info',
  'bg-warning/10 text-warning',
  'bg-lilac/10 text-lilac',
  'bg-primary/10 text-primary',
  'bg-primary/10 text-primary',
];
const entityColour = (() => {
  const cache: Record<string, string> = {};
  let i = 0;
  return (entity: string) => {
    if (!cache[entity]) cache[entity] = ENTITY_PALETTE[i++ % ENTITY_PALETTE.length];
    return cache[entity];
  };
})();
const COLUMNS: ColumnDef<AuditRow>[] = [
  {
    key: 'created_at',
    title: 'Time',
    width: '160px',
    sortable: true,
    render: (v) => {
      if (!v) return <span className="text-muted-foreground/40 text-xs">—</span>;
      const d = parseISO(String(v));
      return isValid(d)
        ? (
          <div className="leading-tight">
            <p className="text-xs text-foreground">{format(d, 'MMM d, yyyy')}</p>
            <p className="text-[10px] text-muted-foreground">{format(d, 'HH:mm:ss')}</p>
          </div>
        )
        : <span className="text-xs text-muted-foreground">{String(v)}</span>;
    },
  },
  {
    key: 'actor_name',
    title: 'Actor',
    width: '180px',
    render: (v) => (
      <span className="text-xs font-medium truncate block">{String(v ?? '—')}</span>
    ),
  },
  {
    key: 'action',
    title: 'Action',
    width: '90px',
    align: 'center',
    render: (v) => {
      const a = String(v ?? '').toLowerCase();
      const cls = ACTION_STYLES[a] ?? 'bg-muted text-muted-foreground border-border';
      return (
        <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${cls}`}>
          {a}
        </span>
      );
    },
  },
  {
    key: 'entity',
    title: 'Entity',
    width: '130px',
    render: (v) => (
      <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium ${entityColour(String(v ?? ''))}`}>
        {}
        {String(v ?? '').replace(/([A-Z])/g, ' $1').trim()}
      </span>
    ),
  },
  {
    key: 'target_label',
    title: 'Target',
    width: '1fr',
    render: (v, row) => {
      const label = String(v ?? '—');
      const path  = row.route_path as string | null;
      return path ? (
        <a
          href={path}
          className="flex items-center gap-1 text-xs text-primary hover:underline underline-offset-2 truncate group"
          title={`Go to ${label}`}
        >
          <span className="truncate">{label}</span>
          <ExternalLink className="w-3 h-3 shrink-0 opacity-50 group-hover:opacity-100 transition-opacity" />
        </a>
      ) : (
        <span className="text-xs text-foreground truncate block">{label}</span>
      );
    },
  },
  {
    key: 'changes',
    title: 'Changes',
    width: '1.4fr',
    render: (v) => {
      const lines = parseChanges(v as string | null);
      if (!lines.length) return <span className="text-muted-foreground/40 text-xs">—</span>;
      const MAX_VISIBLE = 3;
      const visible = lines.slice(0, MAX_VISIBLE);
      const hidden  = lines.length - visible.length;
      const fullText = lines
        .map(l => l.before !== undefined && l.after !== undefined
          ? `${l.field}: ${l.before} → ${l.after}`
          : `${l.field}: ${l.after ?? l.before}`)
        .join('\n');
      return (
        <div className="leading-tight py-0.5" title={fullText}>
          {visible.map((l, i) => (
            <p key={i} className="text-[11px] truncate">
              <span className="text-muted-foreground">{l.field}: </span>
              {l.before !== undefined && l.after !== undefined ? (
                <>
                  <span className="text-destructive/80 line-through">{l.before}</span>
                  <span className="text-muted-foreground mx-1">→</span>
                  <span className="text-success">{l.after}</span>
                </>
              ) : (
                <span className="text-foreground">{l.after ?? l.before}</span>
              )}
            </p>
          ))}
          {hidden > 0 && (
            <p className="text-[10px] text-muted-foreground/60">+{hidden} more</p>
          )}
        </div>
      );
    },
  },
  {
    key: 'ip_address',
    title: 'IP',
    width: '120px',
    render: (v) => (
      <span className="text-xs font-mono text-muted-foreground">{String(v ?? '—')}</span>
    ),
  },
];
const PAGE_SIZE = 25;
export function AuditTrail() {
  const [rows, setRows]       = useState<AuditRow[]>([]);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage]       = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await gql(AUDIT_QUERY, {
        limit:  PAGE_SIZE,
        offset: page * PAGE_SIZE,
        action: actionFilter || undefined,
        entity: entityFilter || undefined,
      });
      setRows(d?.auditLogs ?? []);
      setTotal(d?.auditLogsCount ?? 0);
    } catch (e) {
      console.error('[AuditTrail]', e);
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, entityFilter]);
  useEffect(() => { load(); }, [load]);
  const entityValues = Array.from(new Set(rows.map(r => r.entity))).sort();
  const permission: TablePermission = {
    can_read: true,
    can_create: false, can_update: false, can_delete: false, can_archive: false,
  };
  return (
    <div className="h-full flex flex-col p-6">
      <DataTable<AuditRow>
        title="Audit Trail"
        detail={`${total.toLocaleString()} total events`}
        type="formal"
        data={rows}
        columns={COLUMNS}
        permission={permission}
        loading={loading}
        emptyText="No audit events found."
        search={true}
        checkbox={false}
        column_hide={['id', 'entity_id', 'route_path']}
        pagination={[true, PAGE_SIZE]}
        toolbar={[
          {
            selection: 'action',
            title: 'Action',
            variant: 'text',
            type: 'multiple',
          },
          {
            selection: 'entity',
            title: 'Entity',
            variant: 'text',
            type: 'multiple',
          },
        ]}
        className="flex-1"
      />
    </div>
  );
}