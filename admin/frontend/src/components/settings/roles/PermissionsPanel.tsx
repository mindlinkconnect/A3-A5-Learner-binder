import { useState, useEffect } from 'react';
import { Loader2, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { type Permission, type PermissionGroup, gql } from './types';
const inputCls = 'w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
const addBtnCls = 'flex items-center gap-1.5 w-full px-3 py-2 text-xs text-primary hover:bg-card rounded-lg border border-dashed border-border hover:border-primary/40 transition-colors';
export function PermissionsPanel({ scope = 'security' }: { scope?: 'security' | 'profile' }) {
  const [items, setItems] = useState<Permission[]>([]);
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [editRank, setEditRank] = useState(0);
  const [editGroup, setEditGroup] = useState('');
  // Section the add form is open in: a permission group id ('' for profile), null = closed.
  const [addingIn, setAddingIn] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newRank, setNewRank] = useState(0);
  // Permission group being renamed; 'new' = adding one.
  const [groupEditId, setGroupEditId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  // Security permissions always sit in a group; profile permissions aren't grouped.
  const grouped = scope === 'security';
  const queryPrefix = scope === 'profile' ? 'profile' : 'security';
  const QueryName = `${queryPrefix}Permissions`;
  const TypePrefix = scope === 'profile' ? 'Profile' : 'Security';
  const updateMut = `update${TypePrefix}Permission`;
  const createMut = `create${TypePrefix}Permission`;
  const deleteMut = `delete${TypePrefix}Permission`;
  const gVar = grouped ? ',$gid:String' : '';
  const gArg = grouped ? ',permission_group_id:$gid' : '';
  const load = () => Promise.all([
    gql(`query{${QueryName}{id name hierarchy_rank is_active${grouped ? ' permission_group_id' : ''}}}`),
    grouped ? gql('query{securityPermissionGroups{id name}}') : null,
  ]).then(([d, g]) => { setItems(d[QueryName] ?? []); setGroups(g?.securityPermissionGroups ?? []); setLoading(false); });
  useEffect(() => { load(); }, [scope]);
  const startEdit = (p: Permission) => { setEditId(p.id); setEditVal(p.name); setEditRank(p.hierarchy_rank); setEditGroup(p.permission_group_id ?? ''); };
  const save = async () => {
    await gql(`mutation($id:String!,$name:String,$hierarchy_rank:Int${gVar}){${updateMut}(id:$id,name:$name,hierarchy_rank:$hierarchy_rank${gArg}){id}}`,
      { id: editId, name: editVal, hierarchy_rank: editRank, gid: editGroup || null });
    setEditId(null); load();
  };
  const create = async () => {
    if (!newName.trim()) return;
    await gql(`mutation($name:String!,$hierarchy_rank:Int${grouped ? ',$gid:String!' : ''}){${createMut}(name:$name,hierarchy_rank:$hierarchy_rank${gArg}){id}}`,
      { name: newName, hierarchy_rank: newRank, gid: addingIn || null });
    setAddingIn(null); setNewName(''); setNewRank(0); load();
  };
  const remove = async (id: string) => {
    if (!confirm('Delete permission?')) return;
    await gql(`mutation($id:String!){${deleteMut}(id:$id)}`, { id }); load();
  };
  const saveGroup = async () => {
    if (!groupName.trim()) return;
    if (groupEditId === 'new') await gql('mutation($name:String!){createSecurityPermissionGroup(name:$name){id}}', { name: groupName.trim() });
    else await gql('mutation($id:String!,$name:String!){updateSecurityPermissionGroup(id:$id,name:$name){id}}', { id: groupEditId, name: groupName.trim() });
    setGroupEditId(null); load();
  };
  const removeGroup = async (g: PermissionGroup & { list: Permission[] }) => {
    if (g.list.length) { alert("Move or delete this group's permissions first."); return; }
    if (!confirm(`Delete permission group "${g.name}"? Roles limited to it can then use any permission.`)) return;
    await gql('mutation($id:String!){deleteSecurityPermissionGroup(id:$id)}', { id: g.id }); load();
  };
  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>;
  const sections = (grouped ? groups : [{ id: '', name: '' }])
    .map(g => ({ ...g, list: items.filter(p => !grouped || p.permission_group_id === g.id).sort((a, b) => b.hierarchy_rank - a.hierarchy_rank) }));
  const groupForm = (
    <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
      <input autoFocus value={groupName} onChange={e => setGroupName(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveGroup()}
        placeholder="Permission group name *" className={inputCls} />
      <div className="flex gap-1">
        <button onClick={saveGroup} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">Save</button>
        <button onClick={() => setGroupEditId(null)} className="flex-1 py-1 text-xs bg-secondary text-foreground rounded-md">Cancel</button>
      </div>
    </div>
  );
  return (
    <div className="space-y-4">
      {sections.map(s => (
        <div key={s.id || 'all'} className="space-y-1">
          {grouped && (groupEditId === s.id ? groupForm : (
            <div className="flex items-center justify-between px-1 group">
              <p className="text-[11px] font-semibold text-muted-foreground">{s.name}</p>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => { setGroupEditId(s.id); setGroupName(s.name); }} className="p-1 text-muted-foreground hover:text-primary rounded-md"><Pencil className="w-3 h-3" /></button>
                <button onClick={() => removeGroup(s)} className="p-1 text-muted-foreground hover:text-destructive rounded-md"><Trash2 className="w-3 h-3" /></button>
              </div>
            </div>
          ))}
          {s.list.map(p => (
            <div key={p.id}>
              {editId === p.id ? (
                <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
                  <input value={editVal} onChange={e => setEditVal(e.target.value)} placeholder="Name" className={inputCls} />
                  <input type="number" value={editRank} onChange={e => setEditRank(+e.target.value)} placeholder="Rank" className={inputCls} />
                  {grouped && (
                    <select value={editGroup} onChange={e => setEditGroup(e.target.value)} className={inputCls}>
                      {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                  )}
                  <div className="flex gap-1">
                    <button onClick={save} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md flex items-center justify-center gap-1"><Check className="w-3 h-3" />Save</button>
                    <button onClick={() => setEditId(null)} className="flex-1 py-1 text-xs bg-secondary text-foreground rounded-md flex items-center justify-center gap-1"><X className="w-3 h-3" />Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-card group transition-colors">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono bg-secondary text-primary px-1.5 py-0.5 rounded-md w-8 text-center">{p.hierarchy_rank}</span>
                    <span className="text-sm text-foreground">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => startEdit(p)} className="p-1 text-muted-foreground hover:text-primary rounded-md"><Pencil className="w-3 h-3" /></button>
                    <button onClick={() => remove(p.id)} className="p-1 text-muted-foreground hover:text-destructive rounded-md"><Trash2 className="w-3 h-3" /></button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {addingIn === s.id ? (
            <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
              <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Permission name *" className={inputCls} />
              <input type="number" value={newRank} onChange={e => setNewRank(+e.target.value)} placeholder="Hierarchy rank (100 = highest)" className={inputCls} />
              <div className="flex gap-1">
                <button onClick={create} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">Save</button>
                <button onClick={() => setAddingIn(null)} className="flex-1 py-1 text-xs bg-secondary text-foreground rounded-md">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => { setAddingIn(s.id); setNewName(''); setNewRank(0); }} className={addBtnCls}>
              <Plus className="w-3.5 h-3.5" /> Add permission
            </button>
          )}
        </div>
      ))}
      {grouped && !groups.length && <p className="px-1 text-xs text-muted-foreground">Create a permission group, then add permissions to it.</p>}
      {grouped && (groupEditId === 'new' ? groupForm : (
        <button onClick={() => { setGroupEditId('new'); setGroupName(''); }} className={addBtnCls}>
          <Plus className="w-3.5 h-3.5" /> Add permission group
        </button>
      ))}
    </div>
  );
}
