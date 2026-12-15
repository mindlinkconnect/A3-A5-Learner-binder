import { create } from 'zustand';
export interface NavRoute {
    id: string;
    name: string;
    route_path: string | null;
    route_code: string | null;
    parent_id: string | null;
    /** Marked Paid in the access matrix: locked while the workspace is over its plan's limit */
    is_paid?: boolean;
    can_create?: boolean;
    can_read?: boolean;
    can_update?: boolean;
    can_delete?: boolean;
    children: NavRoute[];
}
interface NavState {
    routes: NavRoute[];
    setRoutes: (routes: NavRoute[]) => void;
}
export const useNavStore = create<NavState>()((set) => ({
    routes: [],
    setRoutes: (routes) => set({ routes }),
}));
export function flattenRoutes(routes: NavRoute[]): NavRoute[] {
    const result: NavRoute[] = [];
    function walk(nodes: NavRoute[]) {
        for (const node of nodes) {
            result.push(node);
            if (node.children?.length) walk(node.children);
        }
    }
    walk(routes);
    return result;
}

/** Whether the signed-in role may do something on a page (its access flags from the sidebar's navigation) */
export function useCanOnPage(path: string, flag: 'can_create' | 'can_update' | 'can_delete'): boolean {
    const routes = useNavStore((s) => s.routes);
    return flattenRoutes(routes).some((r) => r.route_path === path && !!r[flag]);
}
