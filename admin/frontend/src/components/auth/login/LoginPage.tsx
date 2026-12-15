import React, { useEffect } from 'react';
import { LoginForm } from './LoginForm';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';
function hasCookie(name: string): boolean {
    return document.cookie.split(';').some(c => c.trim().startsWith(name + '='));
}
export function LoginPage() {
    const { isAuthenticated, logout } = useAuthStore();
    useEffect(() => {
        if (isAuthenticated && !hasCookie('auth_token')) {
            logout();
        }
    }, [isAuthenticated]);
    if (isAuthenticated && hasCookie('auth_token')) return null;
    return <LoginForm />;
}