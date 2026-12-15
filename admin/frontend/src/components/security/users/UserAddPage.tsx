import { useEffect } from 'react';
import { api } from '@tracker/ui/lib/api.ts';
import { useTableStore } from '@tracker/ui/store/useTableStore.ts';
import {
  CreateUserDrawer,
  type Role,
  type Permission,
} from '../UsersManagement';
import { useState } from 'react';
const gql = (query: string, variables?: any) =>
  api.post('/graphql', { query, variables }).then(r => {
    if (r.data.errors) throw new Error(r.data.errors[0]?.message);
    return r.data.data;
  });
const BACK_URL = '/security/users';
export function UserAddPage() {
  const { isDrawerOpen, drawerId, openDrawer, closeDrawer } = useTableStore();
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  useEffect(() => {
    Promise.all([
      gql('query{securityRoles{id name group_id}}'),
      gql('query{securityPermissions{id name hierarchy_rank}}'),
    ]).then(([r, p]: any[]) => {
      setRoles(r.securityRoles ?? []);
      setPermissions(p.securityPermissions ?? []);
    });
  }, []);
  useEffect(() => {
    openDrawer('user-create');
  }, []);
  const handleClose = () => {
    closeDrawer();
    window.location.href = BACK_URL;
  };
  const handleCreated = () => {
    closeDrawer();
    window.location.href = BACK_URL;
  };
  const isOpen = isDrawerOpen && drawerId === 'user-create';
  return (
    <>
      {}
      <div className="flex flex-1 items-center justify-center text-muted-foreground text-sm">
        Opening create form…
      </div>
      {isOpen && (
        <CreateUserDrawer
          roles={roles}
          permissions={permissions}
          onClose={handleClose}
          onCreated={handleCreated}
        />
      )}
    </>
  );
}