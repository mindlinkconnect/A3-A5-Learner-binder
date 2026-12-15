'use client';
import React, {
  useState, useEffect, useMemo, useCallback, useRef, type KeyboardEvent,
} from 'react';
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
  Search, X, Plus, Trash2, Archive, Pencil, MoreHorizontal,
  Upload, Download, Filter, SlidersHorizontal, Check, ChevronsUpDown,
  Calendar, Columns3, Minus,
} from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';
import { cn } from '../../lib/utils';
import {
  Button, Checkbox, Input,
  Menu, MenuButton, MenuItem, MenuItems, MenuSeparator,
  Popover, PopoverButton, PopoverPanel,
} from '@headlessui/react';
import {
  btnOutline, btnPrimary, btnSm, checkboxCls, checkIconCls, inputCls,
  menuItemCls, menuSepCls, panelCls, skeletonCls,
} from '../../lib/ui';
import { api } from '../../lib/api';
import { useTableStore, type TableRow } from '../../store/useTableStore';
export type TableType = 'formal' | 'informal' | 'excel';
export interface TablePermission {
  can_create?: boolean;
  can_read?: boolean;
  can_update?: boolean;
  can_delete?: boolean;
  can_archive?: boolean;
}
export interface ColumnDef<T = Record<string, unknown>> {
  key: string;
  title?: string;
  render?: (value: unknown, row: T, onCellChange?: (key: string, value: unknown) => void) => React.ReactNode;
  width?: string;
  sortable?: boolean;
  inputType?: 'text' | 'number' | 'select' | 'date' | 'checkbox';
  options?: { label: string; value: string }[];
  align?: 'left' | 'center' | 'right';
  hidden?: boolean;
  readOnly?: boolean;
}
export interface ToolbarFilter {
  title?: string;
  selection: string;
  variant?: 'text' | 'number' | 'date';
  type?: 'single' | 'multiple' | 'range' | 'date' | 'date_range';
}
export interface ToolkitAction {
  type: 'redirect' | 'get' | 'post' | 'put' | 'function' | 'url' | 'modal' | 'drawer';
  uri?: string;
  fn?: (selectedRows?: unknown[]) => void | Promise<void>;
  data?: Record<string, unknown>;
  modalId?: string;
  drawerId?: string;
}
export interface ToolkitItem {
  title?: string;
  icon?: 'plus' | 'upload' | 'download' | 'trash' | 'archive' | 'edit' | 'filter' | string;
  danger?: boolean;
  check?: boolean;
  action?: ToolkitAction;
  shortkey?: string[];
  menu?: ToolkitMenuItem[];
}
export interface ToolkitMenuItem {
  title?: string;
  icon?: string;
  danger?: boolean;
  check?: boolean;
  action?: ToolkitAction;
  shortkey?: string[];
  separator?: boolean;
}
export type DataTableTitle = string | React.ReactNode;
export interface DataTableProps<T extends Record<string, unknown> = Record<string, unknown>> {
  title?: DataTableTitle;
  detail?: string;
  type?: TableType;
  columns?: ColumnDef<T>[];
  data?: T[];
  permission?: TablePermission;
  search?: boolean;
  toolbar?: ToolbarFilter[];
  checkbox?: boolean;
  pagination?: [boolean, number?];
  toolkit?: ToolkitItem[];
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  onArchive?: (row: T) => void;
  onEditAction?: ToolkitAction;
  onDeleteAction?: ToolkitAction;
  onArchiveAction?: ToolkitAction;
  onCellChange?: (rowIndex: number, key: string, value: unknown) => void;
  loading?: boolean;
  emptyText?: string;
  column_hide?: string[];
  className?: string;
}
function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc != null && typeof acc === 'object') {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}
function setNestedValue(
  obj: Record<string, unknown>,
  path: string,
  value: unknown,
): Record<string, unknown> {
  const keys = path.split('.');
  const result = { ...obj };
  let cur: Record<string, unknown> = result;
  for (let i = 0; i < keys.length - 1; i++) {
    cur[keys[i]] = { ...(cur[keys[i]] as Record<string, unknown>) };
    cur = cur[keys[i]] as Record<string, unknown>;
  }
  cur[keys[keys.length - 1]] = value;
  return result;
}
function autoDetectVariant(values: unknown[]): 'text' | 'number' | 'date' {
  const samples = values.filter(v => v != null).slice(0, 20);
  const allNumbers = samples.every(v => !isNaN(Number(v)));
  if (allNumbers && samples.length > 0) return 'number';
  const allDates = samples.every(v => {
    if (typeof v !== 'string') return false;
    const d = parseISO(v);
    return isValid(d);
  });
  if (allDates && samples.length > 0) return 'date';
  return 'text';
}
function matchesSearch(row: Record<string, unknown>, term: string): boolean {
  if (!term) return true;
  const lower = term.toLowerCase();
  function search(val: unknown): boolean {
    if (val == null) return false;
    if (typeof val === 'object') return Object.values(val as Record<string, unknown>).some(search);
    return String(val).toLowerCase().includes(lower);
  }
  return search(row);
}
function formatCellValue(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    try { return JSON.stringify(value); } catch { return String(value); }
  }
  if (typeof value === 'string') {
    const d = parseISO(value);
    if (isValid(d) && value.includes('T')) return format(d, 'MMM d, yyyy');
  }
  return String(value);
}
function Kbd({ keys }: { keys: string[] }) {
  return (
    <span className="ml-auto flex items-center gap-0.5">
      {keys.map((k, i) => (
        <kbd
          key={i}
          className="inline-flex h-4 min-w-[1rem] items-center justify-center rounded-md bg-muted px-1 text-[9px] font-mono text-muted-foreground"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}
function ToolIcon({ name, className }: { name?: string; className?: string }) {
  const cls = cn('w-3.5 h-3.5', className);
  switch (name) {
    case 'plus':    return <Plus className={cls} />;
    case 'upload':  return <Upload className={cls} />;
    case 'download': return <Download className={cls} />;
    case 'trash':   return <Trash2 className={cls} />;
    case 'archive': return <Archive className={cls} />;
    case 'edit':    return <Pencil className={cls} />;
    case 'filter':  return <Filter className={cls} />;
    default:        return <Plus className={cls} />;
  }
}
function TextFilter({
  filter, values, selected, onChange,
}: {
  filter: ToolbarFilter;
  values: string[];
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  const label = filter.title ?? filter.selection;
  const isMultiple = filter.type === 'multiple';
  const displayLabel =
    selected.length === 0 ? label
    : selected.length === 1 ? `${label}: ${selected[0]}`
    : `${label}: ${selected.length} selected`;
  const toggle = (v: string, close: () => void) => {
    if (isMultiple) {
      onChange(selected.includes(v) ? selected.filter(x => x !== v) : [...selected, v]);
    } else {
      onChange(selected[0] === v ? [] : [v]);
      close();
    }
  };
  return (
    <Popover>
      <PopoverButton
        className={cn(
          'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
          selected.length > 0
            ? 'border-primary/50 bg-primary/5 text-primary'
            : 'border-border bg-background text-foreground hover:bg-muted',
        )}
      >
        <Filter className="w-3 h-3" />
        {displayLabel}
        <ChevronDown className="w-3 h-3 opacity-60" />
      </PopoverButton>
      <PopoverPanel transition anchor="bottom start" className={cn(panelCls, 'w-48')}>
        {({ close }) => (
          <>
            {values.map(v => (
              <button
                key={v}
                onClick={() => toggle(v, close)}
                className="flex items-center gap-2 w-full px-2.5 py-1.5 text-xs rounded-md hover:bg-muted transition-colors"
              >
                <span className={cn('w-3.5 h-3.5 rounded-md border flex items-center justify-center shrink-0',
                  selected.includes(v) ? 'bg-primary border-primary' : 'border-border')}>
                  {selected.includes(v) && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
                </span>
                <span className="truncate">{v}</span>
              </button>
            ))}
            {selected.length > 0 && (
              <>
                <div className="h-px bg-border my-1" />
                <button
                  onClick={() => { onChange([]); close(); }}
                  className="flex items-center gap-2 w-full px-2.5 py-1.5 text-xs text-muted-foreground rounded-md hover:bg-muted transition-colors"
                >
                  <X className="w-3 h-3" /> Clear filter
                </button>
              </>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
function NumberRangeFilter({
  filter, selected, onChange,
}: {
  filter: ToolbarFilter;
  selected: [string, string];
  onChange: (v: [string, string]) => void;
}) {
  const [min, max] = selected;
  const hasFilter = min !== '' || max !== '';
  const label = filter.title ?? filter.selection;
  return (
    <Popover>
      <PopoverButton
        className={cn(
          'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
          hasFilter
            ? 'border-primary/50 bg-primary/5 text-primary'
            : 'border-border bg-background text-foreground hover:bg-muted',
        )}
      >
        <Filter className="w-3 h-3" />
        {hasFilter ? `${label}: ${min || '?'} – ${max || '?'}` : label}
        <ChevronDown className="w-3 h-3 opacity-60" />
      </PopoverButton>
      <PopoverPanel transition anchor="bottom start" className={cn(panelCls, 'w-52 p-3')}>
        {({ close }) => (
          <>
            <p className="text-xs font-medium mb-2">{label} range</p>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder="Min"
                value={min}
                onChange={e => onChange([e.target.value, max])}
                className={cn(inputCls, 'h-7 px-2 text-xs')}
              />
              <Input
                type="number"
                placeholder="Max"
                value={max}
                onChange={e => onChange([min, e.target.value])}
                className={cn(inputCls, 'h-7 px-2 text-xs')}
              />
            </div>
            {hasFilter && (
              <button
                onClick={() => { onChange(['', '']); close(); }}
                className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
function DateFilter({
  filter, selected, onChange,
}: {
  filter: ToolbarFilter;
  selected: [string, string];
  onChange: (v: [string, string]) => void;
}) {
  const isRange = filter.type === 'date_range';
  const [from, to] = selected;
  const hasFilter = from !== '' || to !== '';
  const label = filter.title ?? filter.selection;
  return (
    <Popover>
      <PopoverButton
        className={cn(
          'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
          hasFilter
            ? 'border-primary/50 bg-primary/5 text-primary'
            : 'border-border bg-background text-foreground hover:bg-muted',
        )}
      >
        <Calendar className="w-3 h-3" />
        {hasFilter ? `${label}: ${from}${isRange && to ? ` – ${to}` : ''}` : label}
        <ChevronDown className="w-3 h-3 opacity-60" />
      </PopoverButton>
      <PopoverPanel transition anchor="bottom start" className={cn(panelCls, 'w-60 p-3')}>
        {({ close }) => (
          <>
            <p className="text-xs font-medium mb-2">{isRange ? `${label} range` : label}</p>
            <div className="space-y-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{isRange ? 'From' : 'Date'}</label>
                <Input
                  type="date"
                  value={from}
                  onChange={e => onChange([e.target.value, to])}
                  className={cn(inputCls, 'h-7 px-2 text-xs')}
                />
              </div>
              {isRange && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">To</label>
                  <Input
                    type="date"
                    value={to}
                    onChange={e => onChange([from, e.target.value])}
                    className={cn(inputCls, 'h-7 px-2 text-xs')}
                  />
                </div>
              )}
            </div>
            {hasFilter && (
              <button
                onClick={() => { onChange(['', '']); close(); }}
                className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
function InlineTextCell({
  value, onChange, type = 'text',
}: {
  value: unknown; onChange: (v: unknown) => void; type?: 'text' | 'number';
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ''));
  const ref = useRef<HTMLInputElement>(null);
  const commit = () => { setEditing(false); onChange(type === 'number' ? Number(draft) : draft); };
  const cancel = () => { setEditing(false); setDraft(String(value ?? '')); };
  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  if (!editing) {
    return (
      <span
        className="cursor-text select-none block truncate hover:bg-muted/40 px-1 rounded-md"
        onDoubleClick={() => { setDraft(String(value ?? '')); setEditing(true); }}
        title="Double-click to edit"
      >
        {formatCellValue(value)}
      </span>
    );
  }
  return (
    <input
      ref={ref}
      type={type}
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') cancel(); }}
      className="w-full px-1.5 py-0.5 text-sm bg-background border border-primary rounded-md outline-none ring-1 ring-primary/50"
    />
  );
}
function InlineSelectCell({
  value, options, onChange,
}: {
  value: unknown;
  options: { label: string; value: string }[];
  onChange: (v: unknown) => void;
}) {
  const display = options.find(o => o.value === value)?.label ?? String(value ?? '—');
  return (
    <select
      value={String(value ?? '')}
      onChange={e => onChange(e.target.value)}
      className="w-full px-1.5 py-1 text-sm bg-background border border-border rounded-md outline-none focus:border-primary focus:ring-1 focus:ring-primary/50"
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
function ExcelCell({
  value, colDef, onChange, onCancel,
}: {
  value: unknown;
  colDef: ColumnDef<Record<string, unknown>>;
  onChange: (v: unknown) => void;
  onCancel?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ''));
  const ref = useRef<HTMLInputElement | HTMLSelectElement>(null);
  useEffect(() => { if (editing) (ref.current as HTMLElement)?.focus(); }, [editing]);
  const commit = () => {
    setEditing(false);
    onChange(colDef.inputType === 'number' ? Number(draft) : draft);
  };
  const cancel = () => {
    setEditing(false);
    setDraft(String(value ?? ''));
    onCancel?.();
  };
  const isControlled = onCancel !== undefined;
  useEffect(() => {
    if (isControlled) {
      setDraft(String(value ?? ''));
      setEditing(true);
    }
  }, [isControlled]);
  if (!isControlled && !editing) {
    return (
      <div
        className="min-h-[28px] flex items-center px-1.5 cursor-text select-none hover:bg-primary/5 border border-transparent hover:border-primary/30 rounded-md transition-colors"
        onDoubleClick={() => { setDraft(String(value ?? '')); setEditing(true); }}
        title="Double-click to edit"
      >
        <span className="text-sm truncate">{formatCellValue(value)}</span>
      </div>
    );
  }
  if (colDef.inputType === 'select' && colDef.options) {
    return (
      <select
        ref={ref as React.RefObject<HTMLSelectElement>}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        autoFocus
        className="w-full px-1.5 py-0.5 text-sm bg-background border border-primary rounded-md ring-1 ring-primary/50 outline-none"
      >
        {colDef.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  return (
    <input
      ref={ref as React.RefObject<HTMLInputElement>}
      type={colDef.inputType === 'number' ? 'number' : colDef.inputType === 'date' ? 'date' : 'text'}
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') cancel(); }}
      className="w-full px-1.5 py-0.5 text-sm bg-background border border-primary rounded-md ring-1 ring-primary/50 outline-none"
    />
  );
}
function HybridExcelCell({
  value, colDef, displayNode, onChange, align,
}: {
  value: unknown;
  colDef: ColumnDef<Record<string, unknown>>;
  displayNode: React.ReactNode;
  onChange: (v: unknown) => void;
  align?: 'left' | 'center' | 'right';
}) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <div className="min-w-0">
        <ExcelCell
          value={value}
          colDef={colDef}
          onChange={v => { onChange(v); setEditing(false); }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }
  return (
    <div
      className={cn(
        'min-h-[28px] flex items-center px-1 cursor-text select-none',
        'hover:bg-primary/5 border border-transparent hover:border-primary/30 rounded-md transition-colors',
        align === 'center' && 'justify-center',
        align === 'right' && 'justify-end',
      )}
      onDoubleClick={() => setEditing(true)}
      title="Double-click to edit"
    >
      {displayNode}
    </div>
  );
}
async function executeAction(
  action: ToolkitAction,
  selectedRows: unknown[],
  contextRow?: TableRow | null,
) {
  const { type, uri, fn, data, modalId, drawerId } = action;
  const store = useTableStore.getState();
  const row = contextRow ?? (selectedRows[0] as TableRow | undefined) ?? null;
  switch (type) {
    case 'function':
      if (fn) await fn(selectedRows);
      break;
    case 'redirect':
      if (uri) window.location.href = uri;
      break;
    case 'url':
      if (uri) store.navigateTo(uri, row);
      break;
    case 'modal':
      if (modalId) store.openModal(modalId, row);
      break;
    case 'drawer':
      if (drawerId) store.openDrawer(drawerId, row);
      break;
    case 'get':
      if (uri) await api.get(uri);
      break;
    case 'post':
      if (uri) await api.post(uri, { ...data, selectedRows });
      break;
    case 'put':
      if (uri) await api.put(uri, { ...data, selectedRows });
      break;
  }
}
function TablePagination({
  page, total, pageSize, onPageChange, onPageSizeChange,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (s: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = page * pageSize + 1;
  const end = Math.min((page + 1) * pageSize, total);
  return (
    <div className="flex items-center justify-between px-4 py-2.5 border-t border-border bg-muted/20 shrink-0 text-xs text-muted-foreground">
      <div className="flex items-center gap-1.5">
        <span>Displaying</span>
        <select
          value={pageSize}
          onChange={e => { onPageSizeChange(Number(e.target.value)); onPageChange(0); }}
          className="h-6 px-1 rounded-md border border-border bg-background text-xs text-foreground"
        >
          {[10, 25, 50, 100].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span>items per view</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page === 0}
          className="p-1 rounded-md hover:bg-muted disabled:opacity-30 transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        {}
        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
          let p: number;
          if (totalPages <= 5) p = i;
          else if (page < 3) p = i;
          else if (page >= totalPages - 3) p = totalPages - 5 + i;
          else p = page - 2 + i;
          return (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={cn(
                'min-w-[24px] h-6 px-1.5 rounded-md text-xs transition-colors',
                p === page
                  ? 'bg-primary text-primary-foreground font-medium'
                  : 'hover:bg-muted text-muted-foreground',
              )}
            >
              {p + 1}
            </button>
          );
        })}
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages - 1}
          className="p-1 rounded-md hover:bg-muted disabled:opacity-30 transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
export function DataTable<T extends Record<string, unknown> = Record<string, unknown>>({
  title,
  detail,
  type = 'formal',
  columns: columnsProp,
  data = [],
  permission = {},
  search: showSearch = true,
  toolbar = [],
  checkbox: showCheckbox = true,
  pagination: paginationProp,
  toolkit = [],
  onEdit,
  onDelete,
  onArchive,
  onEditAction,
  onDeleteAction,
  onArchiveAction,
  onCellChange,
  loading = false,
  emptyText = 'No data found.',
  column_hide = [],
  className,
}: DataTableProps<T>) {
  const columns = useMemo<ColumnDef<T>[]>(() => {
    const raw = columnsProp && columnsProp.length > 0
      ? columnsProp
      : data.length > 0
        ? Object.keys(data[0]).map(key => ({ key, title: key }))
        : [];
    const hideSet = new Set(column_hide);
    // A hidden key holds the row's record; a column given for it with a render (its action buttons) still shows
    return raw.filter(c => !hideSet.has(c.key) || ('render' in c && !!c.render));
  }, [columnsProp, data, column_hide]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [localData, setLocalData] = useState<T[]>(data);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter(c => c.hidden).map(c => c.key))
  );
  const allColumns = useMemo(() => columns, [columns]);
  const visibleColumns = useMemo(
    () => allColumns.filter(c => !hiddenCols.has(c.key)),
    [allColumns, hiddenCols]
  );
  const toggleCol = (key: string) => {
    setHiddenCols(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  const showPagination = paginationProp?.[0] !== false;
  const [pageSize, setPageSize] = useState(paginationProp?.[1] ?? 10);
  const [filterState, setFilterState] = useState<Record<string, string | string[] | [string, string]>>({});
  useEffect(() => { setLocalData(data); }, [data]);
  const filterValues = useMemo(() => {
    const map: Record<string, string[]> = {};
    toolbar.forEach(f => {
      const vals = Array.from(new Set(
        data.map(row => String(getNestedValue(row, f.selection) ?? '')).filter(Boolean),
      )).sort();
      map[f.selection] = vals;
    });
    return map;
  }, [toolbar, data]);
  const toolbarFilters = useMemo<(ToolbarFilter & { resolvedVariant: 'text' | 'number' | 'date' })[]>(() => {
    return toolbar.map(f => ({
      ...f,
      type: f.type ?? 'single',
      resolvedVariant: f.variant ?? autoDetectVariant(
        data.map(row => getNestedValue(row, f.selection)),
      ),
    }));
  }, [toolbar, data]);
  const processedData = useMemo(() => {
    let rows = [...localData];
    if (searchTerm) {
      rows = rows.filter(row => matchesSearch(row, searchTerm));
    }
    toolbarFilters.forEach(f => {
      const val = filterState[f.selection];
      if (!val) return;
      if (Array.isArray(val)) {
        if (f.type === 'range' || f.type === 'date_range' || f.type === 'date') {
          const [from, to] = val as [string, string];
          rows = rows.filter(row => {
            const rv = getNestedValue(row, f.selection);
            const num = Number(rv);
            const fromN = from !== '' ? Number(from) : -Infinity;
            const toN = to !== '' ? Number(to) : Infinity;
            if (f.resolvedVariant === 'number') return num >= fromN && num <= toN;
            if (f.resolvedVariant === 'date') {
              const d = parseISO(String(rv));
              const dFrom = from ? parseISO(from) : null;
              const dTo = to ? parseISO(to) : null;
              if (dFrom && d < dFrom) return false;
              if (dTo && d > dTo) return false;
              return true;
            }
            return true;
          });
        } else {
          const arr = val as string[];
          if (arr.length > 0) {
            rows = rows.filter(row => {
              const rv = String(getNestedValue(row, f.selection) ?? '');
              return arr.includes(rv);
            });
          }
        }
      } else if (typeof val === 'string' && val !== '') {
        rows = rows.filter(row => {
          const rv = String(getNestedValue(row, f.selection) ?? '');
          return rv === val;
        });
      }
    });
    if (sortKey) {
      rows.sort((a, b) => {
        const av = getNestedValue(a, sortKey);
        const bv = getNestedValue(b, sortKey);
        const cmp = String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }, [localData, searchTerm, toolbarFilters, filterState, sortKey, sortDir]);
  const pagedData = useMemo(() => {
    if (!showPagination) return processedData;
    return processedData.slice(page * pageSize, (page + 1) * pageSize);
  }, [processedData, showPagination, page, pageSize]);
  useEffect(() => { setPage(0); }, [searchTerm, filterState]);
  const allSelected = pagedData.length > 0 && pagedData.every((_, i) => selectedRows.has(page * pageSize + i));
  const someSelected = pagedData.some((_, i) => selectedRows.has(page * pageSize + i));
  const toggleSelectAll = () => {
    const indices = pagedData.map((_, i) => page * pageSize + i);
    if (allSelected) {
      setSelectedRows(prev => { const s = new Set(prev); indices.forEach(i => s.delete(i)); return s; });
    } else {
      setSelectedRows(prev => { const s = new Set(prev); indices.forEach(i => s.add(i)); return s; });
    }
  };
  const toggleRow = (absIdx: number) => {
    setSelectedRows(prev => {
      const s = new Set(prev);
      if (s.has(absIdx)) s.delete(absIdx); else s.add(absIdx);
      return s;
    });
  };
  const selectedRowData = useMemo(() => {
    return Array.from(selectedRows).map(i => processedData[i]).filter(Boolean);
  }, [selectedRows, processedData]);
  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };
  const handleCellChange = useCallback((absRowIdx: number, key: string, value: unknown) => {
    setLocalData(prev => {
      const next = [...prev];
      next[absRowIdx] = setNestedValue(next[absRowIdx], key, value) as T;
      return next;
    });
    onCellChange?.(absRowIdx, key, value);
  }, [onCellChange]);
  useEffect(() => {
    const allItems: (ToolkitItem & { action?: ToolkitAction })[] = [];
    toolkit.forEach(item => {
      if (item.action) allItems.push(item);
      item.menu?.forEach(m => { if (m.action) allItems.push(m as ToolkitItem); });
    });
    const handler = (e: globalThis.KeyboardEvent) => {
      allItems.forEach(item => {
        if (!item.shortkey || !item.action) return;
        const keys = item.shortkey.map(k => k.toLowerCase());
        const ctrl = keys.includes('ctrl');
        const shift = keys.includes('shift');
        const alt = keys.includes('alt');
        const key = keys.find(k => !['ctrl', 'shift', 'alt'].includes(k));
        if (
          ctrl === e.ctrlKey &&
          shift === e.shiftKey &&
          alt === e.altKey &&
          key === e.key.toLowerCase()
        ) {
          e.preventDefault();
          const check = (item as ToolkitMenuItem).check ?? false;
          executeAction(item.action!, check ? selectedRowData : [], null);
        }
      });
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [toolkit, selectedRowData]);
  const gridTemplate = [
    ...(showCheckbox ? ['40px'] : []),
    ...visibleColumns.map(c => c.width ?? '1fr'),
    ...(type !== 'excel' && (permission.can_update || permission.can_delete || permission.can_archive)
      ? ['80px'] : []),
  ].join(' ');
  const primaryToolkit = toolkit.filter(t => !t.menu);
  const menuToolkit = toolkit.filter(t => t.menu);
  return (
    <div className={cn('flex flex-col gap-3 h-full', className)}>
      {}
      <div className="flex items-center justify-between gap-3 shrink-0 w-full">
        {}
        <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
          {(showSearch || toolbar.length > 0) && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {showSearch && (
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    placeholder="Search data..."
                    className="h-8 w-52 pl-8 pr-8 text-xs bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
              {toolbarFilters.map((f, fi) => {
                const key = f.selection;
                if (f.resolvedVariant === 'number' || f.type === 'range') {
                  return (
                    <NumberRangeFilter
                      key={fi}
                      filter={f}
                      selected={(filterState[key] as [string, string]) ?? ['', '']}
                      onChange={v => setFilterState(p => ({ ...p, [key]: v }))}
                    />
                  );
                }
                if (f.resolvedVariant === 'date' || f.type === 'date' || f.type === 'date_range') {
                  return (
                    <DateFilter
                      key={fi}
                      filter={f}
                      selected={(filterState[key] as [string, string]) ?? ['', '']}
                      onChange={v => setFilterState(p => ({ ...p, [key]: v }))}
                    />
                  );
                }
                return (
                  <TextFilter
                    key={fi}
                    filter={f}
                    values={filterValues[key] ?? []}
                    selected={(filterState[key] as string[]) ?? []}
                    onChange={v => setFilterState(p => ({ ...p, [key]: v }))}
                  />
                );
              })}
            </div>
          )}
        </div>
        {}
        {(title || detail) && (
          <div className="shrink-0 flex items-center gap-2 px-3">
            {title && (
              typeof title === 'string'
                ? <span className="text-sm font-semibold whitespace-nowrap">{title}</span>
                : <div className="flex items-center gap-1.5">{title}</div>
            )}
            {detail && title && <span className="text-muted-foreground/40 text-xs select-none">·</span>}
            {detail && (
              <span className="text-[11px] text-muted-foreground whitespace-nowrap">{detail}</span>
            )}
          </div>
        )}
        {}
        <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
          {}
          {selectedRows.size > 0 && (
            <span className="text-xs text-muted-foreground mr-2">
              {selectedRows.size} selected
            </span>
          )}
          {}
          {type === 'excel' && (
            <span className="text-xs text-muted-foreground italic mr-2">
              Double-click any cell to edit
            </span>
          )}
          {}
          {allColumns.length > 0 && (
            <Popover>
              <PopoverButton
                className={cn(
                  'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
                  hiddenCols.size > 0
                    ? 'border-primary/50 bg-primary/5 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted',
                )}
                title="Toggle columns"
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>Columns</span>
                {hiddenCols.size > 0 && (
                  <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
                    {hiddenCols.size}
                  </span>
                )}
              </PopoverButton>
              <PopoverPanel transition anchor="bottom end" className={cn(panelCls, 'w-48')}>
                <p className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground">
                  Toggle columns
                </p>
                <div className="h-px bg-border mb-1" />
                {allColumns.map(col => {
                  const isVisible = !hiddenCols.has(col.key);
                  return (
                    <button
                      key={col.key}
                      onClick={() => toggleCol(col.key)}
                      className="flex items-center gap-2 w-full px-2 py-1.5 text-xs rounded-md hover:bg-muted transition-colors"
                    >
                      <span className={cn(
                        'flex w-3.5 h-3.5 items-center justify-center rounded-md border shrink-0',
                        isVisible ? 'bg-primary border-primary' : 'border-border',
                      )}>
                        {isVisible && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
                      </span>
                      <span className="truncate">{col.title ?? col.key}</span>
                    </button>
                  );
                })}
                {hiddenCols.size > 0 && (
                  <>
                    <div className="h-px bg-border my-1" />
                    <button
                      onClick={() => setHiddenCols(new Set())}
                      className="flex items-center gap-2 w-full px-2 py-1.5 text-xs text-muted-foreground rounded-md hover:bg-muted transition-colors"
                    >
                      <X className="w-3 h-3" /> Show all columns
                    </button>
                  </>
                )}
              </PopoverPanel>
            </Popover>
          )}
          {}
          {toolkit.length > 0 && (
            <div className="flex items-center gap-2">
              {}
              {permission.can_archive && primaryToolkit.filter(t => t.icon === 'archive').map((item, idx) => (
                <Button
                  key={idx}
                  className={cn(btnOutline, btnSm)}
                  onClick={() => item.action && executeAction(item.action, item.check ? selectedRowData : [], null)}
                >
                  <Archive className="w-3.5 h-3.5" />
                  {item.title ?? 'Archive'}
                </Button>
              ))}
              {}
              {primaryToolkit.filter(t => t.icon !== 'archive').map((item, idx) => {
                if ((item.icon === 'plus' || item.title?.toLowerCase().includes('add') || item.title?.toLowerCase().includes('new'))
                  && !permission.can_create) return null;
                return (
                  <Button
                    key={idx}
                    className={cn(btnPrimary, btnSm)}
                    onClick={() => item.action && executeAction(item.action, item.check ? selectedRowData : [], null)}
                  >
                    <ToolIcon name={item.icon} />
                    {item.title}
                    {item.shortkey && <Kbd keys={item.shortkey} />}
                  </Button>
                );
              })}
              {}
              {menuToolkit.map((item, idx) => (
                <Menu key={idx}>
                  <MenuButton className={cn(btnOutline, btnSm)}>
                    {item.icon ? <ToolIcon name={item.icon} /> : <SlidersHorizontal className="w-3.5 h-3.5" />}
                    {item.title ?? 'Actions'}
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </MenuButton>
                  <MenuItems transition anchor="bottom end" className={cn(panelCls, 'min-w-[160px]')}>
                    {item.menu?.map((m, mi) => {
                      if (m.separator) return <MenuSeparator key={mi} className={menuSepCls} />;
                      if (m.danger && !permission.can_delete) return null;
                      if (m.icon === 'archive' && !permission.can_archive) return null;
                      return (
                        <MenuItem
                          key={mi}
                          as="button"
                          className={cn(menuItemCls, m.danger && 'text-destructive')}
                          onClick={() => m.action && executeAction(m.action, m.check ? selectedRowData : [], null)}
                        >
                          <ToolIcon name={m.icon} className={cn('w-3.5 h-3.5', m.danger && 'text-destructive')} />
                          {m.title}
                          {m.shortkey && <Kbd keys={m.shortkey} />}
                        </MenuItem>
                      );
                    })}
                  </MenuItems>
                </Menu>
              ))}
            </div>
          )}
        </div>
      </div>
      {}
      <div className="flex-1 rounded-xl border border-border overflow-hidden flex flex-col min-h-0">
        {}
        <div
          className="grid bg-muted/50 border-b border-border px-3 py-2.5 shrink-0"
          style={{ gridTemplateColumns: gridTemplate }}
        >
          {showCheckbox && (
            <div className="flex items-center">
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected && !allSelected}
                onChange={toggleSelectAll}
                aria-label="Select all"
                className={checkboxCls}
              >
                <Check className={checkIconCls} />
                <Minus className="hidden size-3 text-primary-foreground group-data-indeterminate:block" />
              </Checkbox>
            </div>
          )}
          {visibleColumns.map(col => (
            <div
              key={col.key}
              className={cn(
                'flex items-center gap-1 text-xs font-semibold text-muted-foreground select-none',
                col.align === 'center' && 'justify-center',
                col.align === 'right' && 'justify-end',
                col.sortable !== false && 'cursor-pointer hover:text-foreground transition-colors',
              )}
              onClick={() => col.sortable !== false && handleSort(col.key)}
            >
              {col.title ?? col.key}
              {col.sortable !== false && sortKey === col.key && (
                sortDir === 'asc'
                  ? <ChevronUp className="w-3 h-3" />
                  : <ChevronDown className="w-3 h-3" />
              )}
            </div>
          ))}
          {type !== 'excel' && (permission.can_update || permission.can_delete || permission.can_archive) && (
            <div className="text-xs font-semibold text-muted-foreground text-center">
              Actions
            </div>
          )}
        </div>
        {}
        <div className="flex-1 overflow-y-auto bg-card scrollbar-thin">
          {loading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: pageSize }).map((_, i) => (
                <div key={i} className={cn(skeletonCls, 'h-10 w-full')} />
              ))}
            </div>
          ) : pagedData.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                <Search className="w-4 h-4 opacity-40" />
              </div>
              <p className="text-sm">{emptyText}</p>
            </div>
          ) : (
            pagedData.map((row, pageRowIdx) => {
              const absIdx = page * pageSize + pageRowIdx;
              const isSelected = selectedRows.has(absIdx);
              return (
                <div
                  key={absIdx}
                  className={cn(
                    'grid items-center px-3 py-2.5 border-b border-border/50 last:border-0 transition-colors',
                    'hover:bg-muted/20 group',
                    isSelected && 'bg-primary/5',
                  )}
                  style={{ gridTemplateColumns: gridTemplate }}
                >
                  {}
                  {showCheckbox && (
                    <div className="flex items-center">
                      <Checkbox
                        checked={isSelected}
                        onChange={() => toggleRow(absIdx)}
                        aria-label={`Select row ${absIdx + 1}`}
                        className={checkboxCls}
                      >
                        <Check className={checkIconCls} />
                      </Checkbox>
                    </div>
                  )}
                  {}
                  {visibleColumns.map(col => {
                    const rawValue = getNestedValue(row, col.key);
                    if (type === 'excel' && permission.can_update && !col.readOnly) {
                      if (col.inputType) {
                        if (col.render) {
                          return (
                            <HybridExcelCell
                              key={col.key}
                              value={rawValue}
                              colDef={col as ColumnDef<Record<string, unknown>>}
                              displayNode={col.render(rawValue, row, (k, v) => handleCellChange(absIdx, k, v))}
                              onChange={v => handleCellChange(absIdx, col.key, v)}
                              align={col.align}
                            />
                          );
                        }
                        return (
                          <div key={col.key} className="min-w-0">
                            <ExcelCell
                              value={rawValue}
                              colDef={col as ColumnDef<Record<string, unknown>>}
                              onChange={v => handleCellChange(absIdx, col.key, v)}
                            />
                          </div>
                        );
                      }
                    }
                    if (col.render) {
                      return (
                        <div
                          key={col.key}
                          className={cn(
                            'text-sm min-w-0',
                            col.align === 'center' && 'flex justify-center',
                            col.align === 'right' && 'flex justify-end',
                          )}
                        >
                          {col.render(rawValue, row, (k, v) => handleCellChange(absIdx, k, v))}
                        </div>
                      );
                    }
                    if (type === 'informal' && permission.can_update) {
                      if (col.inputType === 'select' && col.options) {
                        return (
                          <div key={col.key} className="min-w-0">
                            <InlineSelectCell
                              value={rawValue}
                              options={col.options}
                              onChange={v => handleCellChange(absIdx, col.key, v)}
                            />
                          </div>
                        );
                      }
                      if (col.inputType === 'text' || col.inputType === 'number') {
                        return (
                          <div key={col.key} className="min-w-0">
                            <InlineTextCell
                              value={rawValue}
                              onChange={v => handleCellChange(absIdx, col.key, v)}
                              type={col.inputType}
                            />
                          </div>
                        );
                      }
                      if (col.inputType === 'checkbox') {
                        return (
                          <div key={col.key} className="flex justify-start min-w-0">
                            <Checkbox
                              checked={!!rawValue}
                              onChange={v => handleCellChange(absIdx, col.key, v)}
                              className={checkboxCls}
                            >
                              <Check className={checkIconCls} />
                            </Checkbox>
                          </div>
                        );
                      }
                    }
                    return (
                      <div
                        key={col.key}
                        className={cn(
                          'text-sm text-foreground min-w-0',
                          col.align === 'center' && 'text-center',
                          col.align === 'right' && 'text-right',
                        )}
                      >
                        <span className="block truncate">{formatCellValue(rawValue)}</span>
                      </div>
                    );
                  })}
                  {}
                  {type !== 'excel' && (permission.can_update || permission.can_delete || permission.can_archive) && (
                    <div className="flex items-center justify-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <Menu>
                        <MenuButton aria-label="Row actions" className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </MenuButton>
                        <MenuItems transition anchor="bottom end" className={cn(panelCls, 'min-w-[130px]')}>
                          {permission.can_update && (onEdit || onEditAction) && (
                            <MenuItem
                              as="button"
                              className={menuItemCls}
                              onClick={() => {
                                if (onEditAction) executeAction(onEditAction, [], row as TableRow);
                                else onEdit?.(row);
                              }}
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </MenuItem>
                          )}
                          {permission.can_archive && (onArchive || onArchiveAction) && (
                            <MenuItem
                              as="button"
                              className={menuItemCls}
                              onClick={() => {
                                if (onArchiveAction) executeAction(onArchiveAction, [], row as TableRow);
                                else onArchive?.(row);
                              }}
                            >
                              <Archive className="w-3.5 h-3.5" /> Archive
                            </MenuItem>
                          )}
                          {(permission.can_update || permission.can_archive) && permission.can_delete && (
                            <MenuSeparator className={menuSepCls} />
                          )}
                          {permission.can_delete && (onDelete || onDeleteAction) && (
                            <MenuItem
                              as="button"
                              className={cn(menuItemCls, 'text-destructive')}
                              onClick={() => {
                                if (onDeleteAction) executeAction(onDeleteAction, [], row as TableRow);
                                else onDelete?.(row);
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </MenuItem>
                          )}
                        </MenuItems>
                      </Menu>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        {}
        {showPagination && processedData.length > 0 && (
          <TablePagination
            page={page}
            total={processedData.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </div>
    </div>
  );
}
