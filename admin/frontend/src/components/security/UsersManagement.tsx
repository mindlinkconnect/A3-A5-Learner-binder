import { useState, useEffect, useCallback } from 'react';
import {
  Loader2, Plus, Check, X, Pencil, Trash2,
  User, CreditCard, Shield, GitBranch, MapPin,
} from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';
import { DataTable, type TablePermission, type ColumnDef } from '@tracker/ui/components/utils/table.tsx';
import { useTableStore } from '@tracker/ui/store/useTableStore.ts';
const gql = (query: string, variables?: any) => {
  const token = useAuthStore.getState().token;
  return api.post(
    '/graphql',
    { query, variables },
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  ).then(r => {
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
  });
};
export type UserRow = {
  id: string; email: string; username: string;
  firstName: string; lastName: string; mobileNumber: string | null;
  isActive: number; emailVerified: boolean; createdAt: string | null;
  lastSignInAt: string | null; isBlocked: boolean | null;
  role_id: string | null; permission_id: string | null;
  profile_role_id: string | null; profile_permission_id: string | null;
  role: { id: string; name: string; group_id: string | null } | null;
  permission: { id: string; name: string; hierarchy_rank: number } | null;
  profile_role: { id: string; name: string; group_id: string | null } | null;
  profile_permission: { id: string; name: string; hierarchy_rank: number } | null;
  info_location: UserInfoLocation | null;
};
type Payment = {
  id: string; user_id: string; amount: number; currency: string;
  method: string; status: string; reference: string | null;
  notes: string | null; created_at: string | null;
};
export type Role = { id: string; name: string; group_id: string | null };
export type Permission = { id: string; name: string; hierarchy_rank: number };
export type ProfileRole = { id: string; name: string; group_id: string | null };
export type ProfilePermission = { id: string; name: string; hierarchy_rank: number };
type Branch = { id: string; name: string; code: string | null };
type RoleBranch = { branch_id: string; branch: Branch };
type UserInfoLocation = {
  id: string; user_id: string;
  address: string | null; city: string | null; state: string | null;
  country: string | null; postal_code: string | null;
  latitude: number | null; longitude: number | null;
};
const STATUS_COLORS: Record<string, string> = {
  paid: 'text-success bg-success/10',
  pending: 'text-warning bg-warning/10',
  failed: 'text-destructive bg-destructive/10',
  refunded: 'text-info bg-info/10',
};
export function CreateUserDrawer({
  roles, permissions, onClose, onCreated,
}: {
  roles: Role[]; permissions: Permission[];
  onClose: () => void; onCreated: () => void;
}) {
  const [form, setForm] = useState({
    first_name: '', last_name: '', email: '', username: '',
    password: '', mobile_number: '', role_id: '', permission_id: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));
  const submit = async () => {
    if (!form.first_name || !form.last_name || !form.email || !form.username || !form.password) {
      setError('First name, last name, email, username and password are required.');
      return;
    }
    setSaving(true); setError('');
    try {
      await gql(`mutation($email:String!,$username:String!,$first_name:String!,$last_name:String!,$password:String!,$mobile_number:String,$role_id:String,$permission_id:String){
        createUser(email:$email,username:$username,first_name:$first_name,last_name:$last_name,password:$password,mobile_number:$mobile_number,role_id:$role_id,permission_id:$permission_id){id}
      }`, {
        ...form,
        mobile_number: form.mobile_number || null,
        role_id: form.role_id || null,
        permission_id: form.permission_id || null,
      });
      onCreated();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };
  const field = (label: string, key: string, type = 'text', placeholder = '') => (
    <div>
      <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
      <input type={type} value={(form as any)[key]} onChange={e => set(key, e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
    </div>
  );
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/50" onClick={onClose} />
      <div className="w-[420px] bg-background border-l border-border flex flex-col h-full overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">Create User</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {field('First Name *', 'first_name')}
            {field('Last Name *', 'last_name')}
          </div>
          {field('Email *', 'email', 'email')}
          {field('Username *', 'username')}
          {field('Password *', 'password', 'password')}
          {field('Mobile Number', 'mobile_number', 'tel')}
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Role</label>
            <select value={form.role_id} onChange={e => set('role_id', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
              <option value="">-- No Role --</option>
              {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Permission</label>
            <select value={form.permission_id} onChange={e => set('permission_id', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
              <option value="">-- No Permission --</option>
              {[...permissions].sort((a, b) => b.hierarchy_rank - a.hierarchy_rank).map(p =>
                <option key={p.id} value={p.id}>{p.name} (#{p.hierarchy_rank})</option>)}
            </select>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <div className="px-5 py-4 border-t border-border flex gap-2">
          <button onClick={submit} disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 py-2 text-sm bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-lg">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Create
          </button>
          <button onClick={onClose} className="flex-1 py-2 text-sm bg-card hover:bg-secondary text-foreground rounded-lg">Cancel</button>
        </div>
      </div>
    </div>
  );
}
function PaymentForm({ userId, onSaved, onCancel }: { userId: string; onSaved: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({ amount: '', currency: 'USD', method: 'cash', status: 'pending', reference: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));
  const submit = async () => {
    if (!form.amount || isNaN(Number(form.amount))) return;
    setSaving(true);
    try {
      await gql(`mutation($user_id:String!,$amount:Float!,$currency:String,$method:PaymentMethod,$status:PaymentStatus,$reference:String,$notes:String){
        createPayment(user_id:$user_id,amount:$amount,currency:$currency,method:$method,status:$status,reference:$reference,notes:$notes){id}
      }`, { user_id: userId, amount: parseFloat(form.amount), currency: form.currency, method: form.method, status: form.status, reference: form.reference || null, notes: form.notes || null });
      onSaved();
    } finally { setSaving(false); }
  };
  return (
    <div className="p-3 bg-card rounded-lg border border-border space-y-2 mt-2">
      <p className="text-xs text-primary font-medium">New Payment</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-muted-foreground mb-0.5 block">Amount *</label>
          <input type="number" value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0.00"
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-0.5 block">Currency</label>
          <input value={form.currency} onChange={e => set('currency', e.target.value.toUpperCase())}
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-0.5 block">Method</label>
          <select value={form.method} onChange={e => set('method', e.target.value)}
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
            {['cash','card','bank_transfer','online'].map(m => <option key={m} value={m}>{m.replace('_',' ')}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-0.5 block">Status</label>
          <select value={form.status} onChange={e => set('status', e.target.value)}
            className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
            {['pending','paid','failed','refunded'].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <input value={form.reference} onChange={e => set('reference', e.target.value)} placeholder="Reference (optional)"
        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring" />
      <textarea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Notes (optional)" rows={2}
        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
      <div className="flex gap-2">
        <button onClick={submit} disabled={saving || !form.amount}
          className="flex items-center gap-1 px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-md">
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save
        </button>
        <button onClick={onCancel} className="px-3 py-1.5 text-xs bg-secondary text-foreground rounded-md">Cancel</button>
      </div>
    </div>
  );
}
export function UserDetailPanel({ user, roles, permissions, profileRoles, profilePermissions, onClose, onUpdated }: {
  user: UserRow;
  roles: Role[];
  permissions: Permission[];
  profileRoles: ProfileRole[];
  profilePermissions: ProfilePermission[];
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadingPay, setLoadingPay] = useState(true);
  const [addingPay, setAddingPay] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [tab, setTab] = useState<'info' | 'location' | 'payments'>('info');
  const [editing, setEditing] = useState(false);
  const [editRole, setEditRole] = useState(user.role_id ?? '');
  const [editPerm, setEditPerm] = useState(user.permission_id ?? '');
  const [editProfileRole, setEditProfileRole] = useState(user.profile_role_id ?? '');
  const [editProfilePerm, setEditProfilePerm] = useState(user.profile_permission_id ?? '');
  const [editActive, setEditActive] = useState(user.isActive ?? 1);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const initLoc = user.info_location;
  const [locForm, setLocForm] = useState({
    address: initLoc?.address ?? '',
    city: initLoc?.city ?? '',
    state: initLoc?.state ?? '',
    country: initLoc?.country ?? '',
    postal_code: initLoc?.postal_code ?? '',
    latitude: initLoc?.latitude != null ? String(initLoc.latitude) : '',
    longitude: initLoc?.longitude != null ? String(initLoc.longitude) : '',
  });
  const [locSaving, setLocSaving] = useState(false);
  const [locError, setLocError] = useState('');
  const [locSaved, setLocSaved] = useState(false);
  const setLoc = (k: string, v: string) => setLocForm(p => ({ ...p, [k]: v }));
  const loadPayments = useCallback(async () => {
    setLoadingPay(true);
    const d = await gql('query($uid:String!){userPayments(user_id:$uid){id user_id amount currency method status reference notes created_at}}', { uid: user.id });
    setPayments(d.userPayments ?? []);
    setLoadingPay(false);
  }, [user.id]);
  useEffect(() => {
    loadPayments();
    if (user.role_id) {
      gql('query($rid:String!){roleBranches(role_id:$rid){branch_id branch{id name code}}}', { rid: user.role_id })
        .then((d: any) => setBranches((d.roleBranches ?? []).map((rb: RoleBranch) => rb.branch)));
    }
  }, [user.id, user.role_id]);
  const saveEdit = async () => {
    setSaving(true); setSaveError('');
    try {
      await gql(`mutation($id:String!,$isActive:Int,$roleId:String,$permissionId:String,$profileRoleId:String,$profilePermissionId:String){
        updateUser(id:$id,isActive:$isActive,roleId:$roleId,permissionId:$permissionId,profileRoleId:$profileRoleId,profilePermissionId:$profilePermissionId){id}
      }`, {
        id: user.id,
        isActive: editActive,
        roleId: editRole || null,
        permissionId: editPerm || null,
        profileRoleId: editProfileRole || null,
        profilePermissionId: editProfilePerm || null,
      });
      await gql(`mutation($user_id:String!,$role_id:String,$permission_id:String){
        assignUserCompanyRole(user_id:$user_id,role_id:$role_id,permission_id:$permission_id)
      }`, {
        user_id: user.id,
        role_id: editRole || null,
        permission_id: editPerm || null,
      });
      setEditing(false);
      onUpdated(); 
      onClose();   
    } catch (e: any) {
      setSaveError(e.message);
    } finally {
      setSaving(false);
    }
  };
  const deletePayment = async (id: string) => {
    if (!confirm('Delete this payment?')) return;
    await gql('mutation($id:String!){deletePayment(id:$id)}', { id });
    loadPayments();
  };
  const totalPaid = payments.filter(p => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/50" onClick={onClose} />
      <div className="w-[480px] bg-background border-l border-border flex flex-col h-full">
        {}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary/30 flex items-center justify-center text-sm font-semibold text-primary">
              {user.firstName?.[0]}{user.lastName?.[0]}
            </div>
            <div>
              <p className="text-sm font-semibold">{user.firstName} {user.lastName}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        {}
        <div className="flex border-b border-border shrink-0">
          {[
            { id: 'info' as const,     icon: <User className="w-3.5 h-3.5" />,     label: 'Info' },
            { id: 'location' as const, icon: <MapPin className="w-3.5 h-3.5" />,   label: 'Location' },
            { id: 'payments' as const, icon: <CreditCard className="w-3.5 h-3.5" />, label: payments.length > 0 ? `Payments (${payments.length})` : 'Payments' },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${tab === t.id ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>
              <span className="flex items-center justify-center gap-1.5">{t.icon}{t.label}</span>
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'info' && (
            <div className="space-y-4">
              {}
              <div className="grid grid-cols-2 gap-3 text-xs">
                {[['Username', user.username], ['Mobile', user.mobileNumber || '—'], ['Email Verified', user.emailVerified ? 'Yes' : 'No'],
                  ['Joined', user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—']].map(([k, v]) => (
                  <div key={k} className="bg-card rounded-lg p-3">
                    <p className="text-muted-foreground mb-0.5">{k}</p>
                    <p className="text-foreground font-medium">{v}</p>
                  </div>
                ))}
              </div>
              {}
              <div className="bg-card rounded-lg p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">Access & Status</p>
                  {!editing
                    ? <button onClick={() => setEditing(true)} className="flex items-center gap-1 text-xs text-primary hover:text-primary/75">
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                    : <div className="flex gap-2">
                        <button onClick={saveEdit} disabled={saving}
                          className="flex items-center gap-1 text-xs text-success hover:text-success/75 disabled:opacity-50">
                          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save
                        </button>
                        <button onClick={() => { setEditing(false); setSaveError(''); }} className="text-xs text-muted-foreground hover:text-foreground">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                  }
                </div>
                {editing ? (
                  <div className="space-y-2">
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                      <select value={editActive} onChange={e => setEditActive(Number(e.target.value))}
                        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                        <option value={1}>Active</option>
                        <option value={0}>Inactive</option>
                      </select>
                    </div>
                    {}
                    <p className="text-xs text-muted-foreground/60 pt-1">Security</p>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Role</label>
                      <select value={editRole} onChange={e => setEditRole(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                        <option value="">— No Role —</option>
                        {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Permission</label>
                      <select value={editPerm} onChange={e => setEditPerm(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                        <option value="">— No Permission —</option>
                        {[...permissions].sort((a, b) => b.hierarchy_rank - a.hierarchy_rank).map(p =>
                          <option key={p.id} value={p.id}>{p.name} (#{p.hierarchy_rank})</option>)}
                      </select>
                    </div>
                    {}
                    <p className="text-xs text-muted-foreground/60 pt-1">Profile</p>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Profile Role</label>
                      <select value={editProfileRole} onChange={e => setEditProfileRole(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                        <option value="">— No Profile Role —</option>
                        {profileRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Profile Permission</label>
                      <select value={editProfilePerm} onChange={e => setEditProfilePerm(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-background border border-border rounded-md text-foreground focus:outline-none focus:ring-1 focus:ring-ring">
                        <option value="">— No Profile Permission —</option>
                        {[...profilePermissions].sort((a, b) => b.hierarchy_rank - a.hierarchy_rank).map(p =>
                          <option key={p.id} value={p.id}>{p.name} (#{p.hierarchy_rank})</option>)}
                      </select>
                    </div>
                    {saveError && <p className="text-xs text-destructive">{saveError}</p>}
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Status</span>
                      <span className={`font-medium ${user.isActive ? 'text-success' : 'text-muted-foreground'}`}>
                        {user.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    {}
                    <div className="border-t border-border/40 pt-2">
                      <p className="text-muted-foreground/50 text-[10px] mb-1.5">Security</p>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-warning" />Role</span>
                          <span className="text-foreground font-medium">{user.role?.name ?? '—'}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-primary" />Permission</span>
                          <span className="text-foreground font-medium">{user.permission?.name ?? '—'}</span>
                        </div>
                      </div>
                    </div>
                    {}
                    <div className="border-t border-border/40 pt-2">
                      <p className="text-muted-foreground/50 text-[10px] mb-1.5">Profile</p>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-success" />Role</span>
                          <span className="text-foreground font-medium">{user.profile_role?.name ?? '—'}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-lilac" />Permission</span>
                          <span className="text-foreground font-medium">{user.profile_permission?.name ?? '—'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {}
              {branches.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5" />Accessible Branches (via role)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {branches.map(b => (
                      <span key={b.id} className="text-xs bg-success/10 text-success border border-success/20 px-2 py-0.5 rounded-full">
                        {b.name}{b.code && ` · ${b.code}`}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {tab === 'location' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-3">Physical location details for this user.</p>
              </div>
              <div className="space-y-3">
                {[
                  { label: 'Address',     key: 'address',     placeholder: '123 Main St' },
                  { label: 'City',        key: 'city',        placeholder: 'Manila' },
                  { label: 'State / Province', key: 'state',  placeholder: 'Metro Manila' },
                  { label: 'Country',     key: 'country',     placeholder: 'Philippines' },
                  { label: 'Postal Code', key: 'postal_code', placeholder: '1000' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="text-xs text-muted-foreground mb-1 block">{f.label}</label>
                    <input
                      value={(locForm as any)[f.key]}
                      onChange={e => setLoc(f.key, e.target.value)}
                      placeholder={f.placeholder}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Latitude',  key: 'latitude',  placeholder: '14.5995' },
                    { label: 'Longitude', key: 'longitude', placeholder: '120.9842' },
                  ].map(f => (
                    <div key={f.key}>
                      <label className="text-xs text-muted-foreground mb-1 block">{f.label}</label>
                      <input
                        type="number"
                        step="any"
                        value={(locForm as any)[f.key]}
                        onChange={e => setLoc(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    </div>
                  ))}
                </div>
              </div>
              {locError && <p className="text-xs text-destructive">{locError}</p>}
              {locSaved && <p className="text-xs text-success">Location saved.</p>}
              <button
                onClick={async () => {
                  setLocSaving(true); setLocError(''); setLocSaved(false);
                  try {
                    await gql(
                      `mutation($user_id:String!,$address:String,$city:String,$state:String,$country:String,$postal_code:String,$latitude:Float,$longitude:Float){
                        upsertUserInfoLocation(user_id:$user_id,address:$address,city:$city,state:$state,country:$country,postal_code:$postal_code,latitude:$latitude,longitude:$longitude){id}
                      }`,
                      {
                        user_id: user.id,
                        address:     locForm.address     || null,
                        city:        locForm.city        || null,
                        state:       locForm.state       || null,
                        country:     locForm.country     || null,
                        postal_code: locForm.postal_code || null,
                        latitude:    locForm.latitude  !== '' ? parseFloat(locForm.latitude)  : null,
                        longitude:   locForm.longitude !== '' ? parseFloat(locForm.longitude) : null,
                      }
                    );
                    setLocSaved(true);
                    setTimeout(() => setLocSaved(false), 3000);
                  } catch (e: any) {
                    setLocError(e.message);
                  } finally {
                    setLocSaving(false);
                  }
                }}
                disabled={locSaving}
                className="flex items-center justify-center gap-2 w-full py-2 text-sm bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground rounded-lg"
              >
                {locSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Save Location
              </button>
              {}
              {locForm.latitude && locForm.longitude && (
                <a
                  href={`https://www.google.com/maps?q=${locForm.latitude},${locForm.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 text-xs text-primary hover:text-primary/75 py-1"
                >
                  <MapPin className="w-3.5 h-3.5" /> View on Google Maps
                </a>
              )}
            </div>
          )}
          {tab === 'payments' && (
            <div className="space-y-3">
              {}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-card rounded-lg p-3 text-xs">
                  <p className="text-muted-foreground">Total Paid</p>
                  <p className="text-success font-semibold text-base mt-0.5">{totalPaid.toFixed(2)}</p>
                </div>
                <div className="bg-card rounded-lg p-3 text-xs">
                  <p className="text-muted-foreground">Transactions</p>
                  <p className="text-foreground font-semibold text-base mt-0.5">{payments.length}</p>
                </div>
              </div>
              <button onClick={() => setAddingPay(true)}
                className="flex items-center gap-1.5 w-full px-3 py-2 text-xs text-primary hover:bg-card rounded-lg border border-dashed border-border hover:border-primary/40 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Payment
              </button>
              {addingPay && <PaymentForm userId={user.id} onSaved={() => { setAddingPay(false); loadPayments(); }} onCancel={() => setAddingPay(false)} />}
              {loadingPay ? (
                <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>
              ) : payments.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">No payments yet.</p>
              ) : (
                <div className="space-y-2">
                  {payments.map(p => (
                    <div key={p.id} className="bg-card rounded-lg p-3 flex items-start justify-between gap-2">
                      <div className="text-xs space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-foreground font-semibold">{p.currency} {Number(p.amount).toFixed(2)}</span>
                          <span className={`px-1.5 py-0.5 rounded-md text-xs font-medium ${STATUS_COLORS[p.status] ?? 'text-muted-foreground bg-muted-foreground/10'}`}>{p.status}</span>
                        </div>
                        <p className="text-muted-foreground">{p.method.replace('_', ' ')} {p.reference && `· ${p.reference}`}</p>
                        {p.notes && <p className="text-muted-foreground/70 truncate">{p.notes}</p>}
                        <p className="text-muted-foreground/50">{p.created_at ? new Date(p.created_at).toLocaleDateString() : ''}</p>
                      </div>
                      <button onClick={() => deletePayment(p.id)} className="p-1 text-muted-foreground hover:text-destructive shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
const USER_COLUMNS: ColumnDef<UserRow>[] = [
  {
    key: 'firstName',
    title: 'Name',
    width: '2fr',
    render: (_, row) => (
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
          {row.firstName?.[0]}{row.lastName?.[0]}
        </div>
        <span className="text-sm font-medium truncate">{row.firstName} {row.lastName}</span>
      </div>
    ),
  },
  {
    key: 'email',
    title: 'Email',
    width: '2fr',
    render: (v) => <span className="text-xs text-muted-foreground truncate block">{String(v ?? '—')}</span>,
  },
  {
    key: 'role',
    title: 'Role',
    width: '1fr',
    render: (v) => {
      const name = (v as UserRow['role'])?.name;
      return name
        ? <span className="text-xs truncate block">{name}</span>
        : <span className="text-xs text-muted-foreground/40">—</span>;
    },
  },
  {
    key: 'permission',
    title: 'Permission',
    width: '1fr',
    render: (v) => {
      const name = (v as UserRow['permission'])?.name;
      return name
        ? <span className="text-xs truncate block">{name}</span>
        : <span className="text-xs text-muted-foreground/40">—</span>;
    },
  },
  {
    key: 'isActive',
    title: 'Status',
    width: '100px',
    render: (v, row) => row.isBlocked
      ? <span className="text-xs font-medium text-destructive">Blocked</span>
      : (
        <span className={`text-xs font-medium ${v ? 'text-success' : 'text-muted-foreground'}`}>
          {v ? 'Active' : 'Inactive'}
        </span>
      ),
  },
  ...(['createdAt', 'lastSignInAt'] as const).map((key): ColumnDef<UserRow> => ({
    key,
    title: key === 'createdAt' ? 'Joined' : 'Last Sign In',
    width: '120px',
    render: (v) => <span className="text-xs text-muted-foreground">{v ? new Date(String(v)).toLocaleDateString() : '—'}</span>,
  })),
  {
    key: 'emailVerified',
    title: 'Verified',
    width: '80px',
    render: (v) => (
      <span className={`text-xs ${v ? 'text-success' : 'text-muted-foreground'}`}>
        {v ? 'Yes' : 'No'}
      </span>
    ),
  },
];
export function UsersManagement() {
  const [users, setUsers]           = useState<UserRow[]>([]);
  const [total, setTotal]           = useState(0);
  const [loading, setLoading]       = useState(true);
  const [roles, setRoles]           = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [profileRoles, setProfileRoles] = useState<ProfileRole[]>([]);
  const [profilePermissions, setProfilePermissions] = useState<ProfilePermission[]>([]);
  const {
    isDrawerOpen, drawerId, drawerRow,
    openDrawer, closeDrawer,
  } = useTableStore();
  const editingUser  = (isDrawerOpen && drawerId === 'user-edit'   ? drawerRow as UserRow : null);
  const creatingUser = (isDrawerOpen && drawerId === 'user-create'  ? true                : false);
  const permission: TablePermission = {
    can_create:  true,
    can_read:    true,
    can_update:  true,
    can_delete:  true,
    can_archive: false,
  };
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [usersData, countData] = await Promise.all([
        // The resolver defaults to 20 rows; the table pages client-side, so ask for them all.
        gql(`query{users(limit:1000){
          id email username firstName lastName mobileNumber isActive emailVerified createdAt lastSignInAt isBlocked
          role_id permission_id profile_role_id profile_permission_id
          role{id name group_id} permission{id name hierarchy_rank}
          profile_role{id name group_id} profile_permission{id name hierarchy_rank}
          info_location{id user_id address city state country postal_code latitude longitude}
        }}`),
        gql('query{usersCount}'),
      ]);
      setUsers(usersData.users ?? []);
      setTotal(countData.usersCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    Promise.all([
      gql('query{securityRoles{id name group_id}}'),
      gql('query{securityPermissions{id name hierarchy_rank}}'),
      gql('query{profileRoles{id name group_id}}'),
      gql('query{profilePermissions{id name hierarchy_rank}}'),
    ]).then(([r, p, pr, pp]: any[]) => {
      setRoles(r.securityRoles ?? []);
      setPermissions(p.securityPermissions ?? []);
      setProfileRoles(pr.profileRoles ?? []);
      setProfilePermissions(pp.profilePermissions ?? []);
    });
  }, []);
  const deleteUser = async (u: UserRow) => {
    if (!confirm(`Delete user "${u.firstName} ${u.lastName}"? This cannot be undone.`)) return;
    await gql('mutation($id:String!){deleteUser(id:$id)}', { id: u.id });
    load();
  };
  return (
    <div className="h-full flex flex-col p-4 pt-1">
      <DataTable<UserRow>
        title="Users"
        detail={`${total} total users`}
        type="formal"
        data={users}
        columns={USER_COLUMNS}
        permission={permission}
        loading={loading}
        emptyText="No users found."
        pagination={[true, 15]}
        column_hide={[
          'id',
          'role_id',
          'permission_id',
          'mobileNumber',
          'username',
          'info_location',
          'lastName',   
        ]}
        toolbar={[
          { selection: 'isActive',        title: 'Status',     variant: 'text', type: 'single'   },
          { selection: 'role.name',        title: 'Role',       variant: 'text', type: 'multiple' },
          { selection: 'permission.name',  title: 'Permission', variant: 'text', type: 'multiple' },
        ]}
        toolkit={[
          {
            title: 'Add New',
            icon: 'plus',
            action: { type: 'drawer', drawerId: 'user-create' },
          },
        ]}
        onEditAction={{ type: 'drawer', drawerId: 'user-edit' }}
        onDelete={(row) => deleteUser(row)}
      />
      {}
      {creatingUser && (
        <CreateUserDrawer
          roles={roles}
          permissions={permissions}
          onClose={closeDrawer}
          onCreated={() => { closeDrawer(); load(); }}
        />
      )}
      {}
      {editingUser && (
        <UserDetailPanel
          user={editingUser}
          roles={roles}
          permissions={permissions}
          profileRoles={profileRoles}
          profilePermissions={profilePermissions}
          onClose={closeDrawer}
          onUpdated={load}
        />
      )}
    </div>
  );
}