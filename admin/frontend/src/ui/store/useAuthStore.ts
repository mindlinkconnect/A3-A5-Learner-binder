import { create } from 'zustand';
import { persist } from 'zustand/middleware';
interface User {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    username?: string;
    mobileNumber?: string | null;
    bio?: string | null;
    location?: string | null;
    company?: string | null;
    blog?: string | null;
    role_id?: string | null;
    permission_id?: string | null;
    two_fa_enabled?: boolean;
    two_fa_method?: string | null;
    totp_verified?: boolean;
    /** UI language from the profile; null = English */
    language?: string | null;
}
interface AuthState {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    setAuth: (user: User, token: string) => void;
    updateUser: (updates: Partial<User>) => void;
    logout: () => void;
    checkTokenExpiry: () => boolean;
}
function decodeJwtExp(token: string): number | null {
    try {
        const payload = token.split('.')[1];
        const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        return typeof decoded.exp === 'number' ? decoded.exp : null;
    } catch {
        return null;
    }
}
export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            user: null,
            token: null,
            isAuthenticated: false,
            setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
            updateUser: (updates) =>
                set((state) => ({
                    user: state.user ? { ...state.user, ...updates } : state.user,
                })),
            logout: () => set({ user: null, token: null, isAuthenticated: false }),
            checkTokenExpiry: () => {
                const { token } = get();
                if (!token) return false;
                const exp = decodeJwtExp(token);
                if (exp !== null && Date.now() / 1000 > exp) {
                    set({ user: null, token: null, isAuthenticated: false });
                    return true;
                }
                return false;
            },
        }),
        { name: 'auth-storage' }
    )
);