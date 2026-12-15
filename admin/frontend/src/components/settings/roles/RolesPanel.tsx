import { useState, useEffect } from 'react';
import { Loader2, Plus, Pencil, Trash2, Check, X, Shield, GitBranch, Star } from 'lucide-react';
import { type Role, type Permission, type PermissionGroup, type Group, gql } from './types';
import { api } from '@tracker/ui/lib/api.ts';
type Branch = { id: string; name: string; code: string | null; is_active: boolean };
type RoleBranch = { branch_id: string };
type Scope = 'security' | 'profile';
type Props = { group: Group | null; scope?: Scope };
function ops(scope: Scope) {
  const p = scope === 'profile' ? 'Profile' : 'Security';
  const q = scope === 'profile' ? 'profile' : 'security';
  return {
    queryRoles:        `${q}Roles`,
    queryPermissions:  `${q}Permissions`,
    queryPermRoles:    `${q}PermissionRoles`,
    createRole:        `create${p}Role`,
    updateRole:        `update${p}Role`,
    deleteRole:        `delete${p}Role`,
    assignPerm:        scope === 'profile' ? 'assignProfilePermissionToRole'  : 'assignPermissionToRole',
    removePerm:        scope === 'profile' ? 'removeProfilePermissionFromRole' : 'removePermissionFromRole',
  };
}
export function RolesPanel({ group, scope = 'security' }: Props) {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [permGroups, setPermGroups] = useState<PermissionGroup[]>([]);
  const [assigned, setAssigned] = useState<Record<string, string[]>>({});
  const [defaultPerm, setDefaultPerm] = useState<Record<string, string | null>>({});
  // Invite roles per checked permission, keyed `${roleId}:${permissionId}`.
  const [inviteAs, setInviteAs] = useState<Record<string, string[]>>({});
  // What "invites as" can pick: roles of this company or global, and every app's name.
  const [inviteRoles, setInviteRoles] = useState<Role[]>([]);
  const [apps, setApps] = useState<Group[]>([]);
  const [assignedBranches, setAssignedBranches] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [openPanel, setOpenPanel] = useState<Record<string, 'permissions' | 'branches' | null>>({});
  const [panelLoading, setPanelLoading] = useState<string | null>(null);
  const o = ops(scope);
  const loadRoles = () => {
    if (!group) return;
    setLoading(true);
    gql(`query($gid:String){${o.queryRoles}(group_id:$gid){id name group_id is_active${scope === 'security' ? ' is_default permission_group_id' : ''}}}`, { gid: group.id })
      .then((d: any) => { setRoles(d[o.queryRoles] ?? []); setLoading(false); });
  };
  useEffect(() => {
    loadRoles();
    gql(`query{${o.queryPermissions}{id name hierarchy_rank is_active${scope === 'security' ? ' permission_group_id' : ''}}}`)
      .then((d: any) => setPermissions(d[o.queryPermissions] ?? []));
    if (scope === 'security') {
      gql('query{securityPermissionGroups{id name}}').then((d: any) => setPermGroups(d?.securityPermissionGroups ?? []));
      gql('query{securityRoles{id name group_id is_active} securityGroups{id name domain is_active is_selectable}}').then((d: any) => {
        setInviteRoles((d?.securityRoles ?? []).filter((x: Role) => x.is_active));
        setApps(d?.securityGroups ?? []);
      });
    } else setPermGroups([]);
  }, [group?.id, scope]);
  useEffect(() => {
    if (!group) { setBranches([]); return; }
    gql('query{branches{id name code is_active}}')
      .then((d: any) => setBranches((d.branches ?? []).filter((b: Branch) => b.is_active)));
  }, [group?.id]);
  const saveEdit = async () => {
    await gql(`mutation($id:String!,$name:String){${o.updateRole}(id:$id,name:$name){id}}`, { id: editId, name: editVal });
    setEditId(null);
    loadRoles();
  };
  const create = async () => {
    if (!newName.trim() || !group) return;
    await gql(`mutation($gid:String!,$name:String!){${o.createRole}(group_id:$gid,name:$name){id}}`, { gid: group.id, name: newName });
    setAdding(false);
    setNewName('');
    loadRoles();
  };
  const toggleDefault = async (r: Role) => {
    const res: any = await api.post('/graphql', { query: 'mutation($id:String,$gid:String){setDefaultSignupRole(id:$id,group_id:$gid)}', variables: { id: r.is_default ? null : r.id, gid: group?.id } }).catch(() => null);
    if (!res?.data?.data?.setDefaultSignupRole) { alert(res?.data?.errors?.[0]?.message ?? 'Could not change the default role for new users.'); return; }
    // The server drops the default permission from the group's other roles.
    setDefaultPerm(prev => r.is_default ? {} : { [r.id]: prev[r.id] ?? null });
    loadRoles();
  };
  const remove = async (id: string) => {
    if (!confirm('Delete role?')) return;
    await gql(`mutation($id:String!){${o.deleteRole}(id:$id)}`, { id });
    loadRoles();
  };
  const togglePermissions = async (roleId: string) => {
    const current = openPanel[roleId];
    if (current === 'permissions') {
      setOpenPanel(prev => ({ ...prev, [roleId]: null }));
      return;
    }
    setOpenPanel(prev => ({ ...prev, [roleId]: 'permissions' }));
    if (assigned[roleId] !== undefined) return;
    setPanelLoading(roleId);
    const d: any = await gql(`query($rid:String!){${o.queryPermRoles}(role_id:$rid){permission_id${scope === 'security' ? ' is_default invite_role_ids' : ''}}}`, { rid: roleId });
    const links = d[o.queryPermRoles] ?? [];
    setAssigned(prev => ({ ...prev, [roleId]: links.map((r: any) => r.permission_id).filter(Boolean) }));
    setDefaultPerm(prev => ({ ...prev, [roleId]: links.find((r: any) => r.is_default)?.permission_id ?? null }));
    setInviteAs(prev => ({ ...prev, ...Object.fromEntries(links.map((l: any) => [`${roleId}:${l.permission_id}`, l.invite_role_ids ?? []])) }));
    setPanelLoading(null);
  };
  // Limiting a role to a permission group unchecks its permissions from other groups (server-side too).
  const setRolePermGroup = async (r: Role, gid: string | null) => {
    const outside = gid ? (assigned[r.id] ?? []).filter(pid => permissions.find(p => p.id === pid)?.permission_group_id !== gid) : [];
    if (outside.length && !confirm(`This unchecks ${outside.length} permission(s) that aren't in that group. Continue?`)) return;
    await gql(`mutation($id:String!,$gid:String){${o.updateRole}(id:$id,permission_group_id:$gid){id}}`, { id: r.id, gid });
    setAssigned(prev => ({ ...prev, [r.id]: (prev[r.id] ?? []).filter(pid => !outside.includes(pid)) }));
    if (outside.includes(defaultPerm[r.id] ?? '')) setDefaultPerm(prev => ({ ...prev, [r.id]: null }));
    loadRoles();
  };
  const setPermInviteRoles = async (roleId: string, permId: string, ids: string[]) => {
    const d: any = await gql('mutation($rid:String!,$pid:String!,$ids:[String!]!){setPermissionInviteRoles(role_id:$rid,permission_id:$pid,invite_role_ids:$ids)}', { rid: roleId, pid: permId, ids }).catch(() => null);
    if (!d?.setPermissionInviteRoles) { alert('Could not save who this permission invites as.'); return; }
    setInviteAs(prev => ({ ...prev, [`${roleId}:${permId}`]: ids }));
  };
  // This role's own app first, then the apps people can sign up for; hidden apps such as Admin never.
  const inviteChoices = (r: Role) => apps
    .filter(g => g.id === r.group_id || (g.is_selectable && g.is_active))
    .sort((a, b) => Number(b.id === r.group_id) - Number(a.id === r.group_id))
    .map(g => ({ ...g, roles: inviteRoles.filter(x => x.group_id === g.id && x.id !== r.id) }))
    .filter(g => g.roles.length);
  const toggleDefaultPermission = async (roleId: string, permId: string) => {
    const next = defaultPerm[roleId] === permId ? null : permId;
    const d: any = await gql('mutation($rid:String!,$pid:String){setDefaultRolePermission(role_id:$rid,permission_id:$pid)}', { rid: roleId, pid: next }).catch(() => null);
    if (!d?.setDefaultRolePermission) { alert('Only a platform admin can change the default permission for new users.'); return; }
    setDefaultPerm(prev => ({ ...prev, [roleId]: next }));
  };
  const togglePermission = async (roleId: string, permId: string) => {
    const current = assigned[roleId] ?? [];
    const has = current.includes(permId);
    if (has) {
      await gql(`mutation($pid:String!,$rid:String!){${o.removePerm}(permission_id:$pid,role_id:$rid)}`, { pid: permId, rid: roleId });
      setAssigned(prev => ({ ...prev, [roleId]: current.filter(id => id !== permId) }));
      // Unchecking deletes the link, and its default flag and invite role with it.
      if (defaultPerm[roleId] === permId) setDefaultPerm(prev => ({ ...prev, [roleId]: null }));
      setInviteAs(prev => ({ ...prev, [`${roleId}:${permId}`]: [] }));
    } else {
      await gql(`mutation($pid:String!,$rid:String!){${o.assignPerm}(permission_id:$pid,role_id:$rid)}`, { pid: permId, rid: roleId });
      setAssigned(prev => ({ ...prev, [roleId]: [...current, permId] }));
    }
  };
  const toggleBranches = async (roleId: string) => {
    const current = openPanel[roleId];
    if (current === 'branches') {
      setOpenPanel(prev => ({ ...prev, [roleId]: null }));
      return;
    }
    setOpenPanel(prev => ({ ...prev, [roleId]: 'branches' }));
    if (assignedBranches[roleId] !== undefined) return; 
    setPanelLoading(roleId + '-branch');
    const d: any = await gql('query($rid:String!){roleBranches(role_id:$rid){branch_id}}', { rid: roleId });
    const ids = (d.roleBranches ?? []).map((r: RoleBranch) => r.branch_id).filter(Boolean);
    setAssignedBranches(prev => ({ ...prev, [roleId]: ids }));
    setPanelLoading(null);
  };
  const toggleBranch = async (roleId: string, branchId: string) => {
    const current = assignedBranches[roleId] ?? [];
    const has = current.includes(branchId);
    if (has) {
      await gql('mutation($rid:String!,$bid:String!){removeBranchFromRole(role_id:$rid,branch_id:$bid)}', { rid: roleId, bid: branchId });
      setAssignedBranches(prev => ({ ...prev, [roleId]: current.filter(id => id !== branchId) }));
    } else {
      await gql('mutation($rid:String!,$bid:String!){assignBranchToRole(role_id:$rid,branch_id:$bid){id}}', { rid: roleId, bid: branchId });
      setAssignedBranches(prev => ({ ...prev, [roleId]: [...current, branchId] }));
    }
  };
  if (!group) return <p className="text-xs text-muted-foreground py-4 text-center">Select a group first.</p>;
  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>;
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground px-1 mb-2">
        Roles in <span className="text-primary font-medium">{group.name}</span>
      </p>
      {roles.map(r => (
        <div key={r.id}>
          {editId === r.id ? (
            <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
              <input autoFocus value={editVal} onChange={e => setEditVal(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
              <div className="flex gap-1">
                <button onClick={saveEdit} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md flex items-center justify-center gap-1">
                  <Check className="w-3 h-3" /> Save
                </button>
                <button onClick={() => setEditId(null)} className="flex-1 py-1 text-xs bg-secondary text-foreground rounded-md flex items-center justify-center gap-1">
                  <X className="w-3 h-3" /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-card group transition-colors">
              <span className="text-sm text-foreground">
                {r.name}
                {r.is_default && <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded-md bg-warning/10 text-warning border border-warning/20">Default for new users</span>}
                {r.permission_group_id && <span className="ml-2 text-[10px] text-muted-foreground">{permGroups.find(g => g.id === r.permission_group_id)?.name}</span>}
              </span>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {scope === 'security' && (
                  <button
                    onClick={() => toggleDefault(r)}
                    title={r.is_default ? 'Stop assigning to new users' : 'Assign to new users by default'}
                    className={`p-1 rounded-md ${r.is_default ? 'text-warning' : 'text-muted-foreground hover:text-warning/75'}`}
                  >
                    <Star className={`w-3 h-3 ${r.is_default ? 'fill-current' : ''}`} />
                  </button>
                )}
                {}
                <button
                  onClick={() => toggleBranches(r.id)}
                  title="Assign teams"
                  className={`p-1 rounded-md ${openPanel[r.id] === 'branches' ? 'text-success' : 'text-muted-foreground hover:text-success/75'}`}
                >
                  <GitBranch className="w-3 h-3" />
                </button>
                {}
                <button
                  onClick={() => togglePermissions(r.id)}
                  title="Assign permissions"
                  className={`p-1 rounded-md ${openPanel[r.id] === 'permissions' ? 'text-warning' : 'text-muted-foreground hover:text-warning/75'}`}
                >
                  <Shield className="w-3 h-3" />
                </button>
                <button onClick={() => { setEditId(r.id); setEditVal(r.name ?? ''); }} className="p-1 text-muted-foreground hover:text-primary rounded-md">
                  <Pencil className="w-3 h-3" />
                </button>
                <button onClick={() => remove(r.id)} className="p-1 text-muted-foreground hover:text-destructive rounded-md">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
          {}
          {openPanel[r.id] === 'permissions' && (
            <div className="ml-4 mt-1 mb-2 p-2 bg-card rounded-lg border border-border space-y-1">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs text-warning font-medium">
                  Assign Permissions
                  {scope === 'security' && <span className="ml-2 font-normal text-muted-foreground">{r.is_default
                    ? 'Check a permission, then ★ it to make it the default for new users.'
                    : 'Only the default role (★ on the role) gives new users a permission.'}</span>}
                </p>
                <button onClick={() => setOpenPanel(prev => ({ ...prev, [r.id]: null }))} className="text-muted-foreground hover:text-foreground">
                  <X className="w-3 h-3" />
                </button>
              </div>
              {scope === 'security' && permGroups.length > 0 && (
                <label className="flex items-center gap-2 px-2 pb-1 text-xs text-muted-foreground">
                  Permission group
                  <select value={r.permission_group_id ?? ''} onChange={e => setRolePermGroup(r, e.target.value || null)}
                    className="px-2 py-1 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                    <option value="">All permissions</option>
                    {permGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </label>
              )}
              {panelLoading === r.id
                ? <div className="flex justify-center py-2"><Loader2 className="w-3 h-3 animate-spin text-primary" /></div>
                : permissions.filter(p => !r.permission_group_id || p.permission_group_id === r.permission_group_id)
                    .sort((a, b) => b.hierarchy_rank - a.hierarchy_rank).map(p => {
                    const has = (assigned[r.id] ?? []).includes(p.id);
                    const isDefault = !!r.is_default && defaultPerm[r.id] === p.id;
                    const picked = inviteAs[`${r.id}:${p.id}`] ?? [];
                    const togglePick = (id: string) => setPermInviteRoles(r.id, p.id, picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id]);
                    return (
                      <div key={p.id} className="flex items-center gap-2 hover:bg-card px-2 py-1 rounded-md">
                        <label className="flex items-center gap-2 flex-1 cursor-pointer">
                          <input type="checkbox" checked={has} onChange={() => togglePermission(r.id, p.id)} className="w-3.5 h-3.5 accent-primary" />
                          <span className="text-xs text-foreground">{p.name}</span>
                          {isDefault && <span className="px-1.5 py-0.5 text-[10px] rounded-md bg-warning/10 text-warning border border-warning/20">Default for new users</span>}
                          <span className="text-xs text-muted-foreground ml-auto">#{p.hierarchy_rank}</span>
                        </label>
                        {scope === 'security' && has && (
                          <details className="relative">
                            <summary
                              title="The roles users with this role and permission can give people they invite from the Members page"
                              aria-label={`Invite roles for ${r.name} with ${p.name}`}
                              className="list-none [&::-webkit-details-marker]:hidden cursor-pointer max-w-[14rem] truncate px-1.5 py-0.5 text-[11px] bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                              {picked.length ? `Invites as ${inviteRoles.filter(x => picked.includes(x.id)).map(x => x.name).join(', ')}` : "Can't invite"}
                            </summary>
                            <div className="absolute right-0 z-10 mt-1 w-56 max-h-64 overflow-y-auto p-2 space-y-2 bg-card border border-border rounded-md shadow-lg">
                              {inviteChoices(r).map(g => (
                                <div key={g.id} role="group" aria-label={g.name}>
                                  <p className="text-[10px] font-semibold text-muted-foreground mb-0.5">{g.name}</p>
                                  {g.roles.map(x => (
                                    <label key={x.id} className="flex items-center gap-1.5 py-0.5 text-xs text-foreground cursor-pointer">
                                      <input type="checkbox" checked={picked.includes(x.id)} onChange={() => togglePick(x.id)} className="w-3 h-3 accent-primary" />
                                      {x.name}
                                    </label>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                        {scope === 'security' && r.is_default && has && (
                          <button
                            onClick={() => toggleDefaultPermission(r.id, p.id)}
                            title={isDefault ? 'Stop assigning to new users' : 'Give new users with this role this permission'}
                            className={`p-1 rounded-md ${isDefault ? 'text-warning' : 'text-muted-foreground hover:text-warning/75'}`}
                          >
                            <Star className={`w-3 h-3 ${isDefault ? 'fill-current' : ''}`} />
                          </button>
                        )}
                      </div>
                    );
                  })
              }
            </div>
          )}
          {}
          {openPanel[r.id] === 'branches' && (
            <div className="ml-4 mt-1 mb-2 p-2 bg-card rounded-lg border border-border space-y-1">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs text-success font-medium">Assign Teams</p>
                <button onClick={() => setOpenPanel(prev => ({ ...prev, [r.id]: null }))} className="text-muted-foreground hover:text-foreground">
                  <X className="w-3 h-3" />
                </button>
              </div>
              {panelLoading === r.id + '-branch'
                ? <div className="flex justify-center py-2"><Loader2 className="w-3 h-3 animate-spin text-success" /></div>
                : branches.length === 0
                  ? <p className="text-xs text-muted-foreground px-2 py-1">No active teams in this company.</p>
                  : branches.map(b => {
                      const has = (assignedBranches[r.id] ?? []).includes(b.id);
                      return (
                        <label key={b.id} className="flex items-center gap-2 cursor-pointer hover:bg-card px-2 py-1 rounded-md">
                          <input type="checkbox" checked={has} onChange={() => toggleBranch(r.id, b.id)} className="w-3.5 h-3.5 accent-success" />
                          <span className="text-xs text-foreground">{b.name}</span>
                          {b.code && <span className="text-xs font-mono text-muted-foreground ml-auto">{b.code}</span>}
                        </label>
                      );
                    })
              }
            </div>
          )}
        </div>
      ))}
      {adding ? (
        <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
          <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Role name *"
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
          <div className="flex gap-1">
            <button onClick={create} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">Save</button>
            <button onClick={() => setAdding(false)} className="flex-1 py-1 text-xs bg-secondary text-foreground rounded-md">Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAdding(true)}
          className="flex items-center gap-1.5 w-full px-3 py-2 text-xs text-primary hover:bg-card rounded-lg border border-dashed border-border hover:border-primary/40 transition-colors">
          <Plus className="w-3.5 h-3.5" /> Add role
        </button>
      )}
    </div>
  );
}