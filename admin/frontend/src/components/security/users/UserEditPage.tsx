import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
import { useTableStore } from '@tracker/ui/store/useTableStore.ts';
import {
  UserDetailPanel,
  type UserRow,
  type Role,
  type Permission,
  type ProfileRole,
  type ProfilePermission,
} from '../UsersManagement';
const gql = (query: string, variables?: any) =>
  api.post('/graphql', { query, variables }).then(r => {
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
  });
const BACK_URL = '/security/users';
interface Props {
  userId: string;
}
export function UserEditPage({ userId }: Props) {
  const { isDrawerOpen, drawerId, openDrawer, closeDrawer } = useTableStore();
  const [user, setUser]             = useState<UserRow | null>(null);
  const [roles, setRoles]           = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [profileRoles, setProfileRoles] = useState<ProfileRole[]>([]);
  const [profilePermissions, setProfilePermissions] = useState<ProfilePermission[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    Promise.all([
      gql(`query($id:String!){user(id:$id){
        id email username firstName lastName mobileNumber isActive emailVerified createdAt
        role_id permission_id role{id name group_id} permission{id name hierarchy_rank}
        info_location{id user_id address city state country postal_code latitude longitude}
      }}`, { id: userId }),
      gql('query{securityRoles{id name group_id}}'),
      gql('query{securityPermissions{id name hierarchy_rank}}'),
      gql('query{profileRoles{id name group_id}}'),
      gql('query{profilePermissions{id name hierarchy_rank}}'),
    ])
      .then(([userData, rolesData, permissionsData, profileRolesData, profilePermissionsData]: any[]) => {
        const u = userData?.user;
        if (!u) { setError('User not found.'); return; }
        setUser(u);
        setRoles(rolesData?.securityRoles ?? []);
        setPermissions(permissionsData?.securityPermissions ?? []);
        setProfileRoles(profileRolesData?.profileRoles ?? []);
        setProfilePermissions(profilePermissionsData?.profilePermissions ?? []);
        openDrawer('user-edit');
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [userId]);
  const handleClose = () => {
    closeDrawer();
    window.location.href = BACK_URL;
  };
  const handleUpdated = () => {
    if (!userId) return;
    gql(`query($id:String!){user(id:$id){
      id email username firstName lastName mobileNumber isActive emailVerified createdAt
      role_id permission_id role{id name group_id} permission{id name hierarchy_rank}
      info_location{id user_id address city state country postal_code latitude longitude}
    }}`, { id: userId }).then((d: any) => {
      if (d?.user) setUser(d.user);
    });
  };
  const isOpen = isDrawerOpen && drawerId === 'user-edit';
  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-muted-foreground text-sm">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading user…
      </div>
    );
  }
  if (error || !user) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
        <p className="text-sm">{error ?? 'User not found.'}</p>
        <a
          href={BACK_URL}
          className="text-xs text-primary underline-offset-4 hover:underline"
        >
          ← Back to Users
        </a>
      </div>
    );
  }
  return (
    <>
      {}
      <div className="flex flex-1 items-center justify-center text-muted-foreground text-sm">
        Editing {user.firstName} {user.lastName}…
      </div>
      {isOpen && (
        <UserDetailPanel
          user={user}
          roles={roles}
          permissions={permissions}
          profileRoles={profileRoles}
          profilePermissions={profilePermissions}
          onClose={handleClose}
          onUpdated={handleUpdated}
        />
      )}
    </>
  );
}