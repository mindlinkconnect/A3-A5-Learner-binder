import { useState, useEffect } from 'react';
import { Loader2, Plus, Pencil, Trash2, Check, X, LayoutGrid, LogIn } from 'lucide-react';
import { type Group, gql } from './types';
type Props = { onSelect: (g: Group) => void; selected: Group | null };
export function GroupsPanel({ onSelect, selected }: Props) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [editDomain, setEditDomain] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const load = () => gql(`query{securityGroups{id name domain is_active show_app_switcher is_selectable}}`).then(d => { setGroups(d.securityGroups ?? []); setLoading(false); });
  useEffect(() => { load(); }, []);
  const startEdit = (g: Group) => { setEditId(g.id); setEditVal(g.name); setEditDomain(g.domain ?? ''); };
  const save = async () => {
    await gql(`mutation($id:String!,$name:String,$domain:String){updateSecurityGroup(id:$id,name:$name,domain:$domain){id}}`, { id: editId, name: editVal, domain: editDomain || null });
    setEditId(null); load();
  };
  const create = async () => {
    if (!newName.trim()) return;
    await gql(`mutation($name:String!,$domain:String){createSecurityGroup(name:$name,domain:$domain){id}}`, { name: newName, domain: newDomain || null });
    setAdding(false); setNewName(''); setNewDomain(''); load();
  };
  const remove = async (id: string) => {
    if (!confirm('Delete group?')) return;
    await gql(`mutation($id:String!){deleteSecurityGroup(id:$id)}`, { id }); load();
  };
  const toggle = async (g: Group) => {
    const d = await gql(`mutation($id:String!,$is_active:Boolean){updateSecurityGroup(id:$id,is_active:$is_active){id}}`, { id: g.id, is_active: !g.is_active });
    if (!d?.updateSecurityGroup) alert("Couldn't change this group. You can't deactivate the group you're signed in with.");
    load();
  };
  const flip = async (g: Group, key: 'show_app_switcher' | 'is_selectable') => {
    await gql(`mutation($id:String!,$v:Boolean){updateSecurityGroup(id:$id,${key}:$v){id}}`, { id: g.id, v: !g[key] }); load();
  };
  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>;
  return (
    <div className="space-y-1">
      {groups.map(g => (
        <div key={g.id}>
          {editId === g.id ? (
            <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
              <input value={editVal} onChange={e => setEditVal(e.target.value)} placeholder="Name"
                className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
              <input value={editDomain} onChange={e => setEditDomain(e.target.value)} placeholder="Domain (e.g. admin)"
                className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
              <div className="flex gap-1">
                <button onClick={save} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md flex items-center justify-center gap-1"><Check className="w-3 h-3" />Save</button>
                <button onClick={() => setEditId(null)} className="flex-1 py-1 text-xs bg-secondary hover:bg-secondary/80 text-foreground rounded-md flex items-center justify-center gap-1"><X className="w-3 h-3" />Cancel</button>
              </div>
            </div>
          ) : (
            <div onClick={() => onSelect(g)}
              className={`flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer transition-colors group ${selected?.id === g.id ? 'bg-primary/20 border border-primary/40' : 'hover:bg-card border border-transparent'}`}>
              <div className="min-w-0">
                <p className={`flex items-center gap-1.5 text-sm font-medium truncate ${g.is_active ? 'text-foreground' : 'text-muted-foreground line-through'}`}>
                  {g.name}
                  {g.show_app_switcher && <LayoutGrid className="w-3 h-3 text-primary shrink-0" aria-label="Sees Apps switcher" />}
                  {g.is_selectable && <LogIn className="w-3 h-3 text-primary shrink-0" aria-label="Selectable on login and signup" />}
                </p>
                {g.domain && <p className="text-xs text-primary">{g.domain}.localhost</p>}
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                <button onClick={() => toggle(g)} className={`w-7 h-4 rounded-full transition-colors ${g.is_active ? 'bg-primary' : 'bg-secondary'}`}>
                  <span className={`block w-3 h-3 bg-card rounded-full shadow transition-transform mx-0.5 ${g.is_active ? 'translate-x-3' : 'translate-x-0'}`} />
                </button>
                <button onClick={() => flip(g, 'show_app_switcher')} title={g.show_app_switcher ? 'Members see the Apps switcher — click to hide' : 'Members cannot see the Apps switcher — click to show'}
                  className={`p-1 rounded-md ${g.show_app_switcher ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary'}`}><LayoutGrid className="w-3 h-3" /></button>
                <button onClick={() => flip(g, 'is_selectable')} title={g.is_selectable ? 'Selectable on login and signup — click to hide' : 'Hidden from login and signup — click to make selectable'}
                  className={`p-1 rounded-md ${g.is_selectable ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary'}`}><LogIn className="w-3 h-3" /></button>
                <button onClick={() => startEdit(g)} className="p-1 text-muted-foreground hover:text-primary rounded-md"><Pencil className="w-3 h-3" /></button>
                <button onClick={() => remove(g.id)} className="p-1 text-muted-foreground hover:text-destructive rounded-md"><Trash2 className="w-3 h-3" /></button>
              </div>
            </div>
          )}
        </div>
      ))}
      {adding ? (
        <div className="p-2 bg-card rounded-lg space-y-1.5 border border-primary/40">
          <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Group name *"
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
          <input value={newDomain} onChange={e => setNewDomain(e.target.value)} placeholder="Domain (e.g. admin)"
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
          <div className="flex gap-1">
            <button onClick={create} className="flex-1 py-1 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-md">Save</button>
            <button onClick={() => setAdding(false)} className="flex-1 py-1 text-xs bg-secondary text-foreground rounded-md">Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 w-full px-3 py-2 text-xs text-primary hover:bg-card rounded-lg border border-dashed border-border hover:border-primary/40 transition-colors">
          <Plus className="w-3.5 h-3.5" /> Add group
        </button>
      )}
    </div>
  );
}
