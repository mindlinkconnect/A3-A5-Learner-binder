'use client';
import React, {
  useState, useEffect, useMemo, useCallback, useRef,
} from 'react';
import {
  ChevronDown, Search, X, Plus, Trash2, Archive, Pencil,
  MoreHorizontal, Upload, Download, Filter, SlidersHorizontal,
  Check, Calendar, AlertCircle, GripVertical,
} from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';
import { cn } from '../../lib/utils';
import {
  Button, Input,
  Menu, MenuButton, MenuItem, MenuItems, MenuSeparator,
  Popover, PopoverButton, PopoverPanel,
} from '@headlessui/react';
import {
  badgeCls, btnOutline, btnPrimary, btnSm, cardCls, inputCls,
  menuItemCls, menuSepCls, panelCls, skeletonCls,
} from '../../lib/ui';
import { api } from '../../lib/api';
import { useTableStore, type TableRow } from '../../store/useTableStore';
export interface KanbanPermission {
  can_create?: boolean;
  can_read?: boolean;
  can_update?: boolean;
  can_delete?: boolean;
  can_archive?: boolean;
}
export type SwimlaneColor =
  | 'slate' | 'gray' | 'red' | 'orange' | 'amber' | 'yellow'
  | 'lime' | 'green' | 'teal' | 'cyan' | 'blue' | 'indigo'
  | 'violet' | 'purple' | 'pink' | 'rose';
export interface Swimlane {
  value: string;
  label: string;
  color?: SwimlaneColor;
  wipLimit?: number;
}
export interface KanbanCardField<T = Record<string, unknown>> {
  key: string;
  title?: string;
  render?: (value: unknown, row: T, onCellChange?: (key: string, value: unknown) => void) => React.ReactNode;
  primary?: boolean;
  secondary?: boolean;
  badge?: boolean;
  hidden?: boolean;
}
export interface KanbanToolbarFilter {
  title?: string;
  selection: string;
  variant?: 'text' | 'number' | 'date';
  type?: 'single' | 'multiple' | 'range' | 'date' | 'date_range';
}
export interface KanbanToolkitAction {
  type: 'redirect' | 'get' | 'post' | 'put' | 'function' | 'url' | 'modal' | 'drawer';
  uri?: string;
  fn?: (selectedRows?: unknown[]) => void | Promise<void>;
  data?: Record<string, unknown>;
  modalId?: string;
  drawerId?: string;
}
export interface KanbanToolkitMenuItem {
  title?: string;
  icon?: string;
  danger?: boolean;
  check?: boolean;
  action?: KanbanToolkitAction;
  shortkey?: string[];
  separator?: boolean;
}
export interface KanbanToolkitItem {
  title?: string;
  icon?: 'plus' | 'upload' | 'download' | 'trash' | 'archive' | 'edit' | 'filter' | string;
  danger?: boolean;
  check?: boolean;
  action?: KanbanToolkitAction;
  shortkey?: string[];
  menu?: KanbanToolkitMenuItem[];
}
export interface DataKanbanProps<T extends Record<string, unknown> = Record<string, unknown>> {
  title?: string;
  detail?: string;
  groupBy: string;
  swimlanes?: Swimlane[];
  data?: T[];
  permission?: KanbanPermission;
  search?: boolean;
  toolbar?: KanbanToolbarFilter[];
  toolkit?: KanbanToolkitItem[];
  card_fields?: KanbanCardField<T>[];
  field_hide?: string[];
  onMove?: (row: T, newGroupValue: string) => void | Promise<void>;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  onArchive?: (row: T) => void;
  onEditAction?: KanbanToolkitAction;
  onDeleteAction?: KanbanToolkitAction;
  onArchiveAction?: KanbanToolkitAction;
  onCellChange?: (rowIndex: number, key: string, value: unknown) => void;
  loading?: boolean;
  emptyText?: string;
  className?: string;
}
const colorMap: Record<SwimlaneColor, { header: string; badge: string; drop: string }> = {
  slate:  { header: 'bg-muted-foreground/10 text-muted-foreground',  badge: 'bg-muted text-foreground',  drop: 'bg-muted-foreground/5  border-border' },
  gray:   { header: 'bg-muted-foreground/10 text-muted-foreground',   badge: 'bg-muted text-foreground',   drop: 'bg-muted-foreground/5   border-border' },
  red:    { header: 'bg-destructive/10 text-destructive',    badge: 'bg-destructive/10 text-destructive',    drop: 'bg-destructive/5    border-destructive/40' },
  orange: { header: 'bg-warning/10 text-warning', badge: 'bg-warning/10 text-warning', drop: 'bg-warning/5 border-warning/40' },
  amber:  { header: 'bg-warning/10 text-warning',  badge: 'bg-warning/10 text-warning',  drop: 'bg-warning/5  border-warning/40' },
  yellow: { header: 'bg-warning/10 text-warning', badge: 'bg-warning/10 text-warning', drop: 'bg-warning/5 border-warning/40' },
  lime:   { header: 'bg-success/10 text-success',   badge: 'bg-success/10 text-success',   drop: 'bg-success/5   border-success/40' },
  green:  { header: 'bg-success/10 text-success',  badge: 'bg-success/10 text-success',  drop: 'bg-success/5  border-success/40' },
  teal:   { header: 'bg-primary/10 text-primary',   badge: 'bg-primary/10 text-primary',   drop: 'bg-primary/5   border-primary/40' },
  cyan:   { header: 'bg-info/10 text-info',   badge: 'bg-info/10 text-info',   drop: 'bg-info/5   border-info/40' },
  blue:   { header: 'bg-info/10 text-info',   badge: 'bg-info/10 text-info',   drop: 'bg-info/5   border-info/40' },
  indigo: { header: 'bg-primary/10 text-primary', badge: 'bg-primary/10 text-primary', drop: 'bg-primary/5 border-primary/40' },
  violet: { header: 'bg-lilac/10 text-lilac', badge: 'bg-lilac/10 text-lilac', drop: 'bg-lilac/5 border-lilac/40' },
  purple: { header: 'bg-lilac/10 text-lilac', badge: 'bg-lilac/10 text-lilac', drop: 'bg-lilac/5 border-lilac/40' },
  pink:   { header: 'bg-lilac/10 text-lilac',   badge: 'bg-lilac/10 text-lilac',   drop: 'bg-lilac/5   border-lilac/40' },
  rose:   { header: 'bg-destructive/10 text-destructive',   badge: 'bg-destructive/10 text-destructive',   drop: 'bg-destructive/5   border-destructive/40' },
};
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
  if (samples.every(v => !isNaN(Number(v))) && samples.length > 0) return 'number';
  if (samples.every(v => typeof v === 'string' && isValid(parseISO(v))) && samples.length > 0) return 'date';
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
async function executeAction(
  action: KanbanToolkitAction,
  selectedRows: unknown[],
  contextRow?: TableRow | null,
) {
  const { type, uri, fn, data, modalId, drawerId } = action;
  const store = useTableStore.getState();
  const row = contextRow ?? (selectedRows[0] as TableRow | undefined) ?? null;
  switch (type) {
    case 'function':  if (fn) await fn(selectedRows); break;
    case 'redirect':  if (uri) window.location.href = uri; break;
    case 'url':       if (uri) store.navigateTo(uri, row); break;
    case 'modal':     if (modalId) store.openModal(modalId, row); break;
    case 'drawer':    if (drawerId) store.openDrawer(drawerId, row); break;
    case 'get':       if (uri) await api.get(uri); break;
    case 'post':      if (uri) await api.post(uri, { ...data, selectedRows }); break;
    case 'put':       if (uri) await api.put(uri, { ...data, selectedRows }); break;
  }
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
  filter: KanbanToolbarFilter;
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
      <PopoverButton className={cn(
        'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
        selected.length > 0
          ? 'border-primary/50 bg-primary/5 text-primary'
          : 'border-border bg-background text-foreground hover:bg-muted',
      )}>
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
  filter: KanbanToolbarFilter;
  selected: [string, string];
  onChange: (v: [string, string]) => void;
}) {
  const [min, max] = selected;
  const hasFilter = min !== '' || max !== '';
  const label = filter.title ?? filter.selection;
  return (
    <Popover>
      <PopoverButton className={cn(
        'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
        hasFilter ? 'border-primary/50 bg-primary/5 text-primary' : 'border-border bg-background text-foreground hover:bg-muted',
      )}>
        <Filter className="w-3 h-3" />
        {hasFilter ? `${label}: ${min || '?'} – ${max || '?'}` : label}
        <ChevronDown className="w-3 h-3 opacity-60" />
      </PopoverButton>
      <PopoverPanel transition anchor="bottom start" className={cn(panelCls, 'w-52 p-3')}>
        {({ close }) => (
          <>
            <p className="text-xs font-medium mb-2">{label} range</p>
            <div className="flex gap-2">
              <Input type="number" placeholder="Min" value={min} onChange={e => onChange([e.target.value, max])} className={cn(inputCls, 'h-7 px-2 text-xs')} />
              <Input type="number" placeholder="Max" value={max} onChange={e => onChange([min, e.target.value])} className={cn(inputCls, 'h-7 px-2 text-xs')} />
            </div>
            {hasFilter && (
              <button onClick={() => { onChange(['', '']); close(); }} className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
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
  filter: KanbanToolbarFilter;
  selected: [string, string];
  onChange: (v: [string, string]) => void;
}) {
  const isRange = filter.type === 'date_range';
  const [from, to] = selected;
  const hasFilter = from !== '' || to !== '';
  const label = filter.title ?? filter.selection;
  return (
    <Popover>
      <PopoverButton className={cn(
        'flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs transition-colors',
        hasFilter ? 'border-primary/50 bg-primary/5 text-primary' : 'border-border bg-background text-foreground hover:bg-muted',
      )}>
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
                <Input type="date" value={from} onChange={e => onChange([e.target.value, to])} className={cn(inputCls, 'h-7 px-2 text-xs')} />
              </div>
              {isRange && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">To</label>
                  <Input type="date" value={to} onChange={e => onChange([from, e.target.value])} className={cn(inputCls, 'h-7 px-2 text-xs')} />
                </div>
              )}
            </div>
            {hasFilter && (
              <button onClick={() => { onChange(['', '']); close(); }} className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <X className="w-3 h-3" /> Clear
              </button>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
interface KanbanCardProps<T extends Record<string, unknown>> {
  row: T;
  absIdx: number;
  fields: KanbanCardField<T>[];
  permission: KanbanPermission;
  isDragging: boolean;
  onDragStart: (absIdx: number) => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  onArchive?: (row: T) => void;
  onEditAction?: KanbanToolkitAction;
  onDeleteAction?: KanbanToolkitAction;
  onArchiveAction?: KanbanToolkitAction;
  onCellChange: (absIdx: number, key: string, value: unknown) => void;
}
function KanbanCard<T extends Record<string, unknown>>({
  row, absIdx, fields, permission, isDragging,
  onDragStart, onEdit, onDelete, onArchive,
  onEditAction, onDeleteAction, onArchiveAction,
  onCellChange,
}: KanbanCardProps<T>) {
  const primaryField = fields.find(f => f.primary);
  const secondaryField = fields.find(f => f.secondary);
  const bodyFields = fields.filter(f => !f.primary && !f.secondary && !f.hidden);
  const primaryValue = primaryField ? getNestedValue(row, primaryField.key) : null;
  const secondaryValue = secondaryField ? getNestedValue(row, secondaryField.key) : null;
  const hasActions = (permission.can_update && (onEdit || onEditAction))
    || (permission.can_archive && (onArchive || onArchiveAction))
    || (permission.can_delete && (onDelete || onDeleteAction));
  return (
    <div
      draggable
      onDragStart={() => onDragStart(absIdx)}
      className={cn(
        cardCls,
        'relative cursor-grab active:cursor-grabbing select-none group',
        'transition-all duration-150 hover:shadow-md',
        isDragging && 'opacity-40 scale-[0.97] shadow-lg',
      )}
    >
      {}
      <div className="absolute top-2.5 left-2.5 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors">
        <GripVertical className="w-3.5 h-3.5" />
      </div>
      {}
      {hasActions && (
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-10">
          <Menu>
            <MenuButton aria-label="Card actions" className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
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
      <div className="grid gap-1 pb-1.5 pl-8 pr-8 pt-3">
        {primaryField && (
          <div className="text-sm font-semibold leading-snug">
            {primaryField.render
              ? primaryField.render(primaryValue, row, (k, v) => onCellChange(absIdx, k, v))
              : formatCellValue(primaryValue)}
          </div>
        )}
        {secondaryField && (
          <div className="text-xs leading-snug text-muted-foreground">
            {secondaryField.render
              ? secondaryField.render(secondaryValue, row, (k, v) => onCellChange(absIdx, k, v))
              : formatCellValue(secondaryValue)}
          </div>
        )}
      </div>
      {bodyFields.length > 0 && (
        <div className="pb-3 pl-8 pr-3">
          <dl className="space-y-1">
            {bodyFields.map(field => {
              const rawValue = getNestedValue(row, field.key);
              return (
                <div key={field.key} className="flex items-start gap-2 text-xs">
                  {field.title && (
                    <dt className="shrink-0 text-muted-foreground font-medium min-w-[64px]">
                      {field.title}
                    </dt>
                  )}
                  <dd className="flex-1 min-w-0 text-foreground">
                    {field.render
                      ? field.render(rawValue, row, (k, v) => onCellChange(absIdx, k, v))
                      : field.badge
                        ? <span className={cn(badgeCls, 'text-[10px]')}>{formatCellValue(rawValue)}</span>
                        : <span className="block truncate">{formatCellValue(rawValue)}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}
    </div>
  );
}
interface KanbanColumnProps<T extends Record<string, unknown>> {
  swimlane: Swimlane;
  rows: { row: T; absIdx: number }[];
  fields: KanbanCardField<T>[];
  permission: KanbanPermission;
  draggingIdx: number | null;
  onDragStart: (absIdx: number) => void;
  onDrop: (targetValue: string) => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  onArchive?: (row: T) => void;
  onEditAction?: KanbanToolkitAction;
  onDeleteAction?: KanbanToolkitAction;
  onArchiveAction?: KanbanToolkitAction;
  onCellChange: (absIdx: number, key: string, value: unknown) => void;
}
function KanbanColumn<T extends Record<string, unknown>>({
  swimlane, rows, fields, permission, draggingIdx,
  onDragStart, onDrop,
  onEdit, onDelete, onArchive,
  onEditAction, onDeleteAction, onArchiveAction,
  onCellChange,
}: KanbanColumnProps<T>) {
  const [isDragOver, setIsDragOver] = useState(false);
  const colors = swimlane.color ? colorMap[swimlane.color] : colorMap.slate;
  const isOverWip = swimlane.wipLimit != null && rows.length > swimlane.wipLimit;
  return (
    <div
      className="flex flex-col min-w-[260px] w-[260px] shrink-0"
      onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={() => { setIsDragOver(false); onDrop(swimlane.value); }}
    >
      {}
      <div className={cn(
        'flex items-center justify-between px-3 py-2 rounded-t-lg border border-b-0 border-border',
        colors.header,
      )}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold truncate">{swimlane.label}</span>
          <span className={cn(
            'inline-flex items-center justify-center h-4.5 min-w-[20px] px-1.5 rounded-full text-[10px] font-bold',
            colors.badge,
          )}>
            {rows.length}
          </span>
        </div>
        {isOverWip && (
          <span title={`WIP limit exceeded (${swimlane.wipLimit})`}>
            <AlertCircle className="w-3.5 h-3.5 text-destructive shrink-0" />
          </span>
        )}
        {swimlane.wipLimit != null && !isOverWip && (
          <span className="text-[10px] text-muted-foreground/70 shrink-0">
            {rows.length}/{swimlane.wipLimit}
          </span>
        )}
      </div>
      {}
      <div className={cn(
        'flex-1 overflow-y-auto scrollbar-thin rounded-b-lg border border-border transition-colors duration-150',
        isDragOver
          ? cn('border-2 border-dashed', colors.drop)
          : 'bg-muted/30',
      )}>
        <div className="flex flex-col gap-2 p-2 min-h-[120px]">
          {rows.length === 0 && !isDragOver && (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground/40">
              <p className="text-xs">Empty</p>
            </div>
          )}
          {isDragOver && rows.length === 0 && (
            <div className="flex items-center justify-center h-16 rounded-lg border-2 border-dashed border-primary/40 text-primary/40">
              <p className="text-xs">Drop here</p>
            </div>
          )}
          {rows.map(({ row, absIdx }) => (
            <KanbanCard
              key={absIdx}
              row={row}
              absIdx={absIdx}
              fields={fields}
              permission={permission}
              isDragging={draggingIdx === absIdx}
              onDragStart={onDragStart}
              onEdit={onEdit}
              onDelete={onDelete}
              onArchive={onArchive}
              onEditAction={onEditAction}
              onDeleteAction={onDeleteAction}
              onArchiveAction={onArchiveAction}
              onCellChange={onCellChange}
            />
          ))}
          {isDragOver && rows.length > 0 && (
            <div className="h-14 rounded-lg border-2 border-dashed border-primary/40 flex items-center justify-center">
              <p className="text-xs text-primary/50">Drop here</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export function DataKanban<T extends Record<string, unknown> = Record<string, unknown>>({
  title,
  detail,
  groupBy,
  swimlanes: swimlanesProp,
  data = [],
  permission = {},
  search: showSearch = true,
  toolbar = [],
  toolkit = [],
  card_fields: cardFieldsProp,
  field_hide = [],
  onMove,
  onEdit,
  onDelete,
  onArchive,
  onEditAction,
  onDeleteAction,
  onArchiveAction,
  onCellChange,
  loading = false,
  emptyText = 'No data found.',
  className,
}: DataKanbanProps<T>) {
  const cardFields = useMemo<KanbanCardField<T>[]>(() => {
    const raw = cardFieldsProp && cardFieldsProp.length > 0
      ? cardFieldsProp
      : data.length > 0
        ? Object.keys(data[0]).map((key): KanbanCardField<T> => ({ key, title: key }))
        : [];
    const hideSet = new Set([...field_hide, groupBy]);
    return raw.filter(f => !hideSet.has(f.key) && !f.hidden);
  }, [cardFieldsProp, data, field_hide, groupBy]);
  const [localData, setLocalData] = useState<T[]>(data);
  useEffect(() => { setLocalData(data); }, [data]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterState, setFilterState] = useState<Record<string, string | string[] | [string, string]>>({});
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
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
  const toolbarFilters = useMemo<(KanbanToolbarFilter & { resolvedVariant: 'text' | 'number' | 'date' })[]>(() => {
    return toolbar.map(f => ({
      ...f,
      type: f.type ?? 'single',
      resolvedVariant: f.variant ?? autoDetectVariant(data.map(row => getNestedValue(row, f.selection))),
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
            if (f.resolvedVariant === 'number') {
              const fromN = from !== '' ? Number(from) : -Infinity;
              const toN = to !== '' ? Number(to) : Infinity;
              return num >= fromN && num <= toN;
            }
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
    return rows;
  }, [localData, searchTerm, toolbarFilters, filterState]);
  const swimlanes = useMemo<Swimlane[]>(() => {
    if (swimlanesProp && swimlanesProp.length > 0) return swimlanesProp;
    const seen = new Set<string>();
    const auto: Swimlane[] = [];
    data.forEach(row => {
      const v = String(getNestedValue(row, groupBy) ?? '');
      if (v && !seen.has(v)) { seen.add(v); auto.push({ value: v, label: v }); }
    });
    return auto;
  }, [swimlanesProp, data, groupBy]);
  const grouped = useMemo(() => {
    const map = new Map<string, { row: T; absIdx: number }[]>();
    swimlanes.forEach(s => map.set(s.value, []));
    processedData.forEach((row, idx) => {
      const val = String(getNestedValue(row, groupBy) ?? '');
      if (map.has(val)) {
        map.get(val)!.push({ row, absIdx: idx });
      } else {
        if (!map.has('__other__')) map.set('__other__', []);
        map.get('__other__')!.push({ row, absIdx: idx });
      }
    });
    return map;
  }, [processedData, swimlanes, groupBy]);
  const hasOther = (grouped.get('__other__')?.length ?? 0) > 0;
  const totalCount = processedData.length;
  const handleCellChange = useCallback((absRowIdx: number, key: string, value: unknown) => {
    setLocalData(prev => {
      const next = [...prev];
      next[absRowIdx] = setNestedValue(next[absRowIdx], key, value) as T;
      return next;
    });
    onCellChange?.(absRowIdx, key, value);
  }, [onCellChange]);
  const handleDragStart = useCallback((absIdx: number) => {
    setDraggingIdx(absIdx);
  }, []);
  const handleDrop = useCallback(async (targetValue: string) => {
    if (draggingIdx == null) return;
    const row = processedData[draggingIdx];
    if (!row) return;
    const currentValue = String(getNestedValue(row, groupBy) ?? '');
    if (currentValue === targetValue) { setDraggingIdx(null); return; }
    setLocalData(prev => {
      const next = [...prev];
      const realIdx = prev.findIndex((r, i) => r === row);
      if (realIdx === -1) return prev;
      next[realIdx] = setNestedValue(next[realIdx], groupBy, targetValue) as T;
      return next;
    });
    setDraggingIdx(null);
    await onMove?.(row, targetValue);
  }, [draggingIdx, processedData, groupBy, onMove]);
  useEffect(() => {
    const allItems: (KanbanToolkitItem & { action?: KanbanToolkitAction })[] = [];
    toolkit.forEach(item => {
      if (item.action) allItems.push(item);
      item.menu?.forEach(m => { if (m.action) allItems.push(m as KanbanToolkitItem); });
    });
    const handler = (e: globalThis.KeyboardEvent) => {
      allItems.forEach(item => {
        if (!item.shortkey || !item.action) return;
        const keys = item.shortkey.map(k => k.toLowerCase());
        const ctrl = keys.includes('ctrl');
        const shift = keys.includes('shift');
        const alt = keys.includes('alt');
        const key = keys.find(k => !['ctrl', 'shift', 'alt'].includes(k));
        if (ctrl === e.ctrlKey && shift === e.shiftKey && alt === e.altKey && key === e.key.toLowerCase()) {
          e.preventDefault();
          executeAction(item.action!, [], null);
        }
      });
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [toolkit]);
  const primaryToolkit = toolkit.filter(t => !t.menu);
  const menuToolkit = toolkit.filter(t => t.menu);
  return (
    <div className={cn('flex flex-col gap-4 h-full', className)}>
      {}
      {(title || detail || toolkit.length > 0) && (
        <div className="flex items-start justify-between gap-4 shrink-0">
          <div>
            {title && <h1 className="text-lg font-semibold leading-tight">{title}</h1>}
            {detail && <p className="text-xs text-muted-foreground mt-0.5">{detail}</p>}
          </div>
          {toolkit.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              {permission.can_archive && primaryToolkit.filter(t => t.icon === 'archive').map((item, idx) => (
                <Button key={idx} className={cn(btnOutline, btnSm)}
                  onClick={() => item.action && executeAction(item.action, [], null)}>
                  <Archive className="w-3.5 h-3.5" />
                  {item.title ?? 'Archive'}
                </Button>
              ))}
              {primaryToolkit.filter(t => t.icon !== 'archive').map((item, idx) => {
                if (
                  (item.icon === 'plus' || item.title?.toLowerCase().includes('add') || item.title?.toLowerCase().includes('new'))
                  && !permission.can_create
                ) return null;
                return (
                  <Button key={idx} className={cn(btnPrimary, btnSm)}
                    onClick={() => item.action && executeAction(item.action, [], null)}>
                    <ToolIcon name={item.icon} />
                    {item.title}
                    {item.shortkey && <Kbd keys={item.shortkey} />}
                  </Button>
                );
              })}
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
                          onClick={() => m.action && executeAction(m.action, [], null)}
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
      )}
      {}
      {(showSearch || toolbar.length > 0) && (
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {showSearch && (
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search cards..."
                className="h-8 w-52 pl-8 pr-8 text-xs bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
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
                  key={fi} filter={f}
                  selected={(filterState[key] as [string, string]) ?? ['', '']}
                  onChange={v => setFilterState(p => ({ ...p, [key]: v }))}
                />
              );
            }
            if (f.resolvedVariant === 'date' || f.type === 'date' || f.type === 'date_range') {
              return (
                <DateFilter
                  key={fi} filter={f}
                  selected={(filterState[key] as [string, string]) ?? ['', '']}
                  onChange={v => setFilterState(p => ({ ...p, [key]: v }))}
                />
              );
            }
            return (
              <TextFilter
                key={fi} filter={f}
                values={filterValues[key] ?? []}
                selected={(filterState[key] as string[]) ?? []}
                onChange={v => setFilterState(p => ({ ...p, [key]: v }))}
              />
            );
          })}
          {}
          <div className="ml-auto">
            <span className="text-xs text-muted-foreground">{totalCount} item{totalCount !== 1 ? 's' : ''}</span>
          </div>
        </div>
      )}
      {}
      <div className="flex-1 min-h-0 overflow-hidden">
        {loading ? (
          <div className="flex gap-4 h-full overflow-x-auto pb-2">
            {(swimlanesProp ?? [{ value: '1' }, { value: '2' }, { value: '3' }]).map((_, i) => (
              <div key={i} className="flex flex-col min-w-[260px] w-[260px] gap-2">
                <div className={cn(skeletonCls, 'h-9 w-full rounded-t-lg rounded-b-none')} />
                <div className="flex flex-col gap-2 p-2 bg-muted/30 rounded-b-lg border border-t-0 border-border flex-1">
                  {Array.from({ length: 3 }).map((_, j) => (
                    <div key={j} className={cn(skeletonCls, 'h-24 w-full rounded-lg')} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : processedData.length === 0 && !swimlanes.length ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
            <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
              <Search className="w-4 h-4 opacity-40" />
            </div>
            <p className="text-sm">{emptyText}</p>
          </div>
        ) : (
          <div
            className="flex gap-4 h-full overflow-x-auto pb-2"
            onDragEnd={() => setDraggingIdx(null)}
          >
            {swimlanes.map(swimlane => (
              <KanbanColumn
                key={swimlane.value}
                swimlane={swimlane}
                rows={grouped.get(swimlane.value) ?? []}
                fields={cardFields}
                permission={permission}
                draggingIdx={draggingIdx}
                onDragStart={handleDragStart}
                onDrop={handleDrop}
                onEdit={onEdit}
                onDelete={onDelete}
                onArchive={onArchive}
                onEditAction={onEditAction}
                onDeleteAction={onDeleteAction}
                onArchiveAction={onArchiveAction}
                onCellChange={handleCellChange}
              />
            ))}
            {}
            {hasOther && (
              <KanbanColumn
                swimlane={{ value: '__other__', label: 'Other', color: 'gray' }}
                rows={grouped.get('__other__') ?? []}
                fields={cardFields}
                permission={permission}
                draggingIdx={draggingIdx}
                onDragStart={handleDragStart}
                onDrop={handleDrop}
                onEdit={onEdit}
                onDelete={onDelete}
                onArchive={onArchive}
                onEditAction={onEditAction}
                onDeleteAction={onDeleteAction}
                onArchiveAction={onArchiveAction}
                onCellChange={handleCellChange}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}