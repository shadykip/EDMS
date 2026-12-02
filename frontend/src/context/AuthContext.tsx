import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, type User } from '../api/client';

interface AuthContextValue {
    user: User | null;
    initializing: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [initializing, setInitializing] = useState(true);

    useEffect(() => {
        api
            .request<{ user: User }>('/auth/me')
            .then((res) => setUser(res.user))
            .catch(() => api.setToken(null))
            .finally(() => setInitializing(false));
    }, []);

    async function login(email: string, password: string) {
        const res = await api.request<{ token: string; user: User }>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });
        api.setToken(res.token);
        setUser(res.user);
    }

    async function logout() {
        await api.request('/auth/logout', { method: 'POST' }).catch(() => { });
        api.setToken(null);
        setUser(null);
    }

    return (
        <AuthContext.Provider value={{ user, initializing, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}