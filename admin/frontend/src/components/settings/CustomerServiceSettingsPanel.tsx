import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, AlertCircle, X, RefreshCw, Key, Database, ArrowRightLeft, MousePointerClick, ChevronRight, Check } from 'lucide-react';
import Xarrow, { Xwrapper } from 'react-xarrows';
import { api } from '@tracker/ui/lib/api.ts';
import { Checkbox } from '@headlessui/react';
import { checkboxCls, checkIconCls } from '@tracker/ui/lib/ui.ts';
type Role = { id: string; name: string; is_active: boolean };
type Group = { id: string; name: string; is_active: boolean; roles: Role[] };
type TransferMap = Record<string, string[]>;
const SETTINGS_QUERY = `
  query {
    customerServiceSettings {
      view_role_ids
      transfer_role_ids
    }
  }
`;
const GROUPS_QUERY = `
  query {
    securityGroups {
      id
      name
      is_active
      roles {
        id
        name
        is_active
      }
    }
  }
`;
const UPDATE_MUTATION = `
  mutation UpdateCSSettings($view_role_ids: [String!]!, $transfer_role_ids: JSON!) {
    updateCustomerServiceSettings(
      view_role_ids: $view_role_ids
      transfer_role_ids: $transfer_role_ids
    ) {
      view_role_ids
      transfer_role_ids
    }
  }
`;
function ViewRoleGroup({
  group,
  selectedRoleIds,
  focusedRoleId,
  disabled,
  onToggle,
  onHover,
  onFocus,
}: {
  group: Group;
  selectedRoleIds: string[];
  focusedRoleId: string | null;
  disabled: boolean;
  onToggle: (roleId: string, checked: boolean) => void;
  onHover: (roleId: string | null) => void;
  onFocus: (roleId: string) => void;
}) {
  return (
    <div className="mb-6 last:mb-2">
      <div className="flex items-center gap-3 mb-1">
        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
          <span className="text-primary text-[10px] font-bold uppercase">{group.name.substring(0, 3)}</span>
        </div>
        <span className="font-semibold text-foreground text-sm">{group.name}</span>
      </div>
      <div className="relative ml-[15px] pl-[26px] border-l-2 border-border/60 py-2 flex flex-col gap-2">
        {group.roles.map((role, idx) => {
          const isLast = idx === group.roles.length - 1;
          const checked = selectedRoleIds.includes(role.id);
          const isFocused = focusedRoleId === role.id;
          return (
            <div
              key={role.id}
              className="relative flex items-center"
              onMouseEnter={() => onHover(role.id)}
              onMouseLeave={() => onHover(null)}
            >
              <div className="absolute -left-[28px] top-1/2 w-[26px] border-t-2 border-border/60 z-0" />
              {isLast && (
                <div className="absolute -left-[30px] top-1/2 bottom-[-20px] w-2 bg-card z-0" />
              )}
              <div
                id={`view-${role.id}`}
                className={[
                  'relative z-10 flex items-center gap-3 px-3 py-2.5 rounded-lg border w-full transition-all',
                  checked ? 'bg-primary/5 border-primary/30' : 'bg-background border-border/50 hover:bg-muted/40',
                  isFocused ? 'border-primary/60 shadow-[inset_3px_0_0_0_hsl(var(--primary))]' : '',
                ].filter(Boolean).join(' ')}
              >
                {}
                <Checkbox
                  checked={checked}
                  disabled={disabled}
                  onChange={(val) => onToggle(role.id, val)}
                  aria-label={`Enable ${role.name} as view role`}
                  className={checkboxCls}
                >
                  <Check className={checkIconCls} />
                </Checkbox>
                {}
                <span className={`text-sm font-medium flex-1 min-w-0 truncate ${disabled ? 'text-muted-foreground' : 'text-foreground'}`}>
                  {role.name}
                </span>
                {disabled && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0" />}
                {}
                {!disabled && (
                  <button
                    onClick={() => onFocus(role.id)}
                    title="Configure transfer roles for this role"
                    className={[
                      'flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition-all shrink-0',
                      isFocused
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-primary/10 text-primary hover:bg-primary/20',
                    ].join(' ')}
                  >
                    Configure
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function TransferRoleGroup({
  group,
  selectedRoleIds,
  disabled,
  onToggle,
  onHover,
}: {
  group: Group;
  selectedRoleIds: string[];
  disabled: boolean;
  onToggle: (roleId: string, checked: boolean) => void;
  onHover: (roleId: string | null) => void;
}) {
  return (
    <div className="mb-6 last:mb-2">
      <div className="flex items-center gap-3 mb-1">
        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
          <span className="text-primary text-[10px] font-bold uppercase">{group.name.substring(0, 3)}</span>
        </div>
        <span className="font-semibold text-foreground text-sm">{group.name}</span>
      </div>
      <div className="relative ml-[15px] pl-[26px] border-l-2 border-border/60 py-2 flex flex-col gap-2">
        {group.roles.map((role, idx) => {
          const isLast = idx === group.roles.length - 1;
          const checked = selectedRoleIds.includes(role.id);
          return (
            <div
              key={role.id}
              className="relative flex items-center"
              onMouseEnter={() => onHover(role.id)}
              onMouseLeave={() => onHover(null)}
            >
              <div className="absolute -left-[28px] top-1/2 w-[26px] border-t-2 border-border/60 z-0" />
              {isLast && (
                <div className="absolute -left-[30px] top-1/2 bottom-[-20px] w-2 bg-card z-0" />
              )}
              <div
                id={`transfer-${role.id}`}
                className={[
                  'relative z-10 flex items-center gap-3 px-3 py-2.5 rounded-lg border w-full transition-all',
                  checked ? 'bg-primary/5 border-primary/30' : 'bg-background border-border/50 hover:bg-muted/40',
                ].filter(Boolean).join(' ')}
              >
                <Checkbox
                  checked={checked}
                  disabled={disabled}
                  onChange={(val) => onToggle(role.id, val)}
                  aria-label={role.name}
                  className={checkboxCls}
                >
                  <Check className={checkIconCls} />
                </Checkbox>
                <span className={`text-sm font-medium flex-1 min-w-0 truncate ${disabled ? 'text-muted-foreground' : 'text-foreground'}`}>
                  {role.name}
                </span>
                {disabled && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0" />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function SectionSkeleton() {
  return (
    <div className="flex flex-col animate-pulse gap-6">
      {[1, 2].map(i => (
        <div key={i}>
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg bg-muted" />
            <div className="h-5 w-24 bg-muted rounded-md" />
          </div>
          <div className="ml-[15px] pl-[26px] border-l-2 border-muted space-y-2 py-2">
            {[1, 2].map(j => (
              <div key={j} className="h-10 bg-muted rounded-lg" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function CustomerServiceSettingsPanel() {
  const [viewRoleIds, setViewRoleIds] = useState<string[]>([]);
  const [transferMap, setTransferMap] = useState<TransferMap>({});
  const [selectedViewRoleId, setSelectedViewRoleId] = useState<string | null>(null);
  const [allGroups, setAllGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hoveredRole, setHoveredRole] = useState<string | null>(null);
  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [settingsRes, groupsRes] = await Promise.all([
        api.post('/graphql', { query: SETTINGS_QUERY }),
        api.post('/graphql', { query: GROUPS_QUERY }),
      ]);
      const settingsErrors = settingsRes.data?.errors;
      const groupsErrors = groupsRes.data?.errors;
      if (settingsErrors?.length || groupsErrors?.length) {
        const msg = settingsErrors?.[0]?.message || groupsErrors?.[0]?.message || 'Failed to load settings.';
        setLoadError(msg);
        return;
      }
      const settings = settingsRes.data?.data?.customerServiceSettings;
      const groups: Group[] = groupsRes.data?.data?.securityGroups ?? [];
      const viewIds: string[] = (settings?.view_role_ids as string[]) ?? [];
      const rawTransfer = settings?.transfer_role_ids;
      const map: TransferMap = (rawTransfer && !Array.isArray(rawTransfer)) ? (rawTransfer as TransferMap) : {};
      setViewRoleIds(viewIds);
      setTransferMap(map);
      const filteredGroups = groups
        .filter(g => g.is_active)
        .map(g => ({ ...g, roles: g.roles.filter(r => r.is_active) }))
        .filter(g => g.roles.length > 0);
      setAllGroups(filteredGroups);
      if (!selectedViewRoleId && viewIds.length > 0) {
        setSelectedViewRoleId(viewIds[0]);
      }
    } catch (err: any) {
      setLoadError(err?.message ?? 'Failed to load settings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);
  const handleToggle = async (section: 'view' | 'transfer', roleId: string, checked: boolean) => {
    if (section === 'transfer' && !selectedViewRoleId) return;
    setError(null);
    const snapView = [...viewRoleIds];
    const snapMap = { ...transferMap };
    let newViewIds: string[];
    let newTransferMap: TransferMap;
    if (section === 'view') {
      newViewIds = checked
        ? [...viewRoleIds, roleId]
        : viewRoleIds.filter(id => id !== roleId);
      newTransferMap = transferMap;
      if (!selectedViewRoleId) setSelectedViewRoleId(roleId);
    } else {
      newViewIds = viewRoleIds;
      const currentIds = transferMap[selectedViewRoleId!] ?? [];
      newTransferMap = {
        ...transferMap,
        [selectedViewRoleId!]: checked
          ? [...currentIds, roleId]
          : currentIds.filter(id => id !== roleId),
      };
    }
    setViewRoleIds(newViewIds);
    setTransferMap(newTransferMap);
    setSaving(true);
    try {
      const res = await api.post('/graphql', {
        query: UPDATE_MUTATION,
        variables: { view_role_ids: newViewIds, transfer_role_ids: newTransferMap },
      });
      const gqlErrors = res.data?.errors;
      if (gqlErrors?.length) throw new Error(gqlErrors[0]?.message ?? 'Mutation failed.');
      const updated = res.data?.data?.updateCustomerServiceSettings;
      if (updated) {
        setViewRoleIds((updated.view_role_ids as string[]) ?? newViewIds);
        const rawTransfer = updated.transfer_role_ids;
        setTransferMap((rawTransfer && !Array.isArray(rawTransfer)) ? (rawTransfer as TransferMap) : newTransferMap);
      }
    } catch (err: any) {
      setViewRoleIds(snapView);
      setTransferMap(snapMap);
      setError(err?.message ?? 'Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  const selectedViewRole = selectedViewRoleId
    ? allGroups.flatMap(g => g.roles).find(r => r.id === selectedViewRoleId) ?? null
    : null;
  const currentTransferIds = selectedViewRoleId ? (transferMap[selectedViewRoleId] ?? []) : [];
  return (
    <div className="w-full h-full flex flex-col gap-4 min-h-0">
      {}
      <div className="shrink-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Customer Support Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Check roles that can view the queue. Click <span className="font-medium text-foreground">Configure →</span> on any role to set which teams it can transfer chats to.
        </p>
      </div>
      {loadError && !loading && (
        <div className="shrink-0 flex items-start gap-3 px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">Failed to load settings</p>
            <p className="text-xs opacity-90 mt-0.5">{loadError}</p>
          </div>
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-destructive/20 hover:bg-destructive/30 rounded-md transition-colors shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}
      {error && (
        <div className="shrink-0 flex items-start gap-3 px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p className="flex-1 text-sm">{error}</p>
          <button onClick={() => setError(null)} className="p-1 hover:opacity-70 transition-opacity">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {}
      <Xwrapper>
        <div
          className="relative flex-1 min-h-0 flex flex-col lg:flex-row gap-5"
          onMouseLeave={() => setHoveredRole(null)}
        >
          {}
          <div className="hidden lg:flex absolute left-1/2 top-[24px] -translate-x-1/2 w-10 items-center justify-center z-0 pointer-events-none">
            <div className="w-full h-[2px] bg-border/60" />
            <div className="absolute right-[-4px] w-0 h-0 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent border-l-[6px] border-l-border/60" />
            <div className="absolute left-[-2px] w-1.5 h-1.5 rounded-full bg-border/60" />
          </div>
          {}
          {Object.entries(transferMap).flatMap(([vId, tIds]) =>
            tIds.map(tId => {
              const isSelected = selectedViewRoleId === vId;
              const isHovered = hoveredRole === vId || hoveredRole === tId;
              if (hoveredRole && !isHovered && !isSelected) return null;
              const active = isHovered || isSelected;
              return (
                <Xarrow
                  key={`${vId}-${tId}`}
                  start={`view-${vId}`}
                  end={`transfer-${tId}`}
                  color={active ? 'rgba(239,68,68,0.8)' : 'rgba(99,102,241,0.2)'}
                  strokeWidth={active ? 2 : 1.5}
                  path="smooth"
                  dashness={active ? { animation: 1 } : false}
                  showHead
                  headSize={6}
                  passProps={{ style: { opacity: active ? 1 : 0.3, transition: 'all 0.2s', pointerEvents: 'none' } }}
                />
              );
            })
          )}
          {}
          <section className="relative z-10 flex-1 min-w-0 min-h-0 h-full rounded-xl border border-border bg-card shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-primary/20 bg-primary/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-bold text-primary">View Roles</h2>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-primary/20 border border-primary/30">
                <Key className="w-3 h-3 text-primary" />
                <span className="text-[10px] font-mono font-bold text-primary">PK</span>
              </div>
            </div>
            <div className="px-5 py-2.5 border-b border-border bg-muted/20 shrink-0">
              <p className="text-xs text-muted-foreground">
                Check a role to grant queue access. Click <span className="font-medium text-foreground">Configure →</span> on any role to set its transfer targets.
              </p>
            </div>
            <div className="p-5 flex-1 overflow-y-auto">
              {loading ? (
                <SectionSkeleton />
              ) : allGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No active roles found. Create roles in Roles &amp; Permissions settings.
                </p>
              ) : (
                allGroups.map(group => (
                  <ViewRoleGroup
                    key={group.id}
                    group={group}
                    selectedRoleIds={viewRoleIds}
                    focusedRoleId={selectedViewRoleId}
                    disabled={saving}
                    onToggle={(id, checked) => handleToggle('view', id, checked)}
                    onHover={setHoveredRole}
                    onFocus={setSelectedViewRoleId}
                  />
                ))
              )}
            </div>
          </section>
          {}
          <section className="relative z-10 flex-1 min-w-0 min-h-0 h-full rounded-xl border border-border bg-card shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-success/20 bg-success/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <ArrowRightLeft className="w-4 h-4 text-success shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-success leading-none">Transfer Roles</h2>
                  {selectedViewRole && (
                    <p className="text-[10px] text-success/80 mt-0.5 truncate">for {selectedViewRole.name}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md bg-success/20 border border-success/30 shrink-0">
                <Key className="w-3 h-3 text-success" />
                <span className="text-[10px] font-mono font-bold text-success">FK</span>
              </div>
            </div>
            <div className="px-5 py-2.5 border-b border-border bg-muted/20 shrink-0">
              <p className="text-xs text-muted-foreground">
                {selectedViewRole
                  ? <>Members of <span className="font-medium text-foreground">{selectedViewRole.name}</span> can transfer chats to the checked roles below.</>
                  : 'Click Configure → on a checked view role to manage its transfer targets.'}
              </p>
            </div>
            <div className="p-5 flex-1 overflow-y-auto relative">
              {loading ? (
                <SectionSkeleton />
              ) : allGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No active roles found. Create roles in Roles &amp; Permissions settings.
                </p>
              ) : (
                <>
                  {!selectedViewRoleId && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-card/85 backdrop-blur-[2px] rounded-b-xl">
                      <MousePointerClick className="w-8 h-8 text-muted-foreground/30" />
                      <p className="text-sm text-muted-foreground text-center px-8 leading-relaxed">
                        Click <span className="font-semibold text-foreground">Configure →</span> on any role on the left to choose which teams it can transfer chats to.
                      </p>
                    </div>
                  )}
                  {allGroups.map(group => (
                    <TransferRoleGroup
                      key={group.id}
                      group={group}
                      selectedRoleIds={currentTransferIds}
                      disabled={saving || !selectedViewRoleId}
                      onToggle={(id, checked) => handleToggle('transfer', id, checked)}
                      onHover={setHoveredRole}
                    />
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      </Xwrapper>
      {saving && (
        <div className="shrink-0 flex items-center justify-center gap-2 text-xs text-primary py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Saving changes…
        </div>
      )}
    </div>
  );
}