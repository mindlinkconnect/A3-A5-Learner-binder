export type Group      = { id: string; name: string; domain: string | null; is_active: boolean; show_app_switcher?: boolean; is_selectable?: boolean };
export type Permission = { id: string; name: string; hierarchy_rank: number; is_active: boolean; permission_group_id?: string | null };
export type PermissionGroup = { id: string; name: string };
export type Role       = { id: string; name: string; group_id: string; is_active: boolean; is_default?: boolean; permission_group_id?: string | null };
export type Route      = { id: string; name: string; route_path: string | null; route_code: string | null; icon: string | null; sort_order: number | null; parent_id: string | null; is_active: boolean; group_id: string };
export type Access     = { route_id: string; can_create: boolean; can_read: boolean; can_update: boolean; can_delete: boolean; can_archive: boolean };
export const gql = (query: string, variables?: any) =>
  import('@tracker/ui/lib/api.ts').then(m => m.api.post('/graphql', { query, variables }).then(r => r.data.data));
