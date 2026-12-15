import { useEffect, useState } from 'react';
import { RoleSelectionModal } from './login/RoleSelectionModal';
import { useAuthStore } from '../../store/useAuthStore';
import { api } from '../../lib/api';
const ME_QUERY = `
  query {
    me { id email firstName lastName username role_id permission_id two_fa_enabled two_fa_method totp_verified language }
    needsWorkspaceSetup
  }
`;
export function RoleGuard() {
    const { isAuthenticated, token, updateUser } = useAuthStore();
    const [needsRole, setNeedsRole] = useState(false);
    useEffect(() => {
        if (!isAuthenticated || !token) return;
        api.post(
            '/graphql',
            { query: ME_QUERY },
            { headers: { Authorization: `Bearer ${token}` } }
        )
            .then((res) => {
                const me = res.data?.data?.me;
                if (!me) return;
                updateUser({
                    role_id: me.role_id,
                    permission_id: me.permission_id,
                    two_fa_enabled: me.two_fa_enabled,
                    two_fa_method: me.two_fa_method,
                    totp_verified: me.totp_verified,
                    language: me.language,
                });
                // No role, or a role (e.g. the default signup role) but no company yet.
                setNeedsRole(!!res.data?.data?.needsWorkspaceSetup);
            })
            .catch(() => {});
    }, [isAuthenticated, token]);
    if (!isAuthenticated || !needsRole) return null;
    return <RoleSelectionModal open={true} token={token!} />;
}