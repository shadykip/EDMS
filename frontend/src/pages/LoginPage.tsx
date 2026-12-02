import React, { useState } from 'react';
import { KeyRound, Shield } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
    const { user, login } = useAuth();
    const [email, setEmail] = useState('admin@dms.local');
    const [password, setPassword] = useState('Secret123!');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    if (user) {
        return <Navigate to="/documents" replace />;
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            await login(email, password);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="min-h-full bg-zinc-950 flex items-center justify-center p-4">
            <div className="w-full max-w-sm">
                <div className="flex items-center gap-2.5 text-white mb-8">
                    <div className="w-8 h-8 rounded-md bg-white text-zinc-950 flex items-center justify-center">
                        <Shield className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div>
                        <span className="font-semibold tracking-tight text-sm block">VaultDMS</span>
                        <span className="text-[11px] text-zinc-400 block">On-Premise Document Control</span>
                    </div>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-4"
                >
                    <div>
                        <h1 className="text-sm font-medium text-white">Authenticate Session</h1>
                        <p className="text-xs text-zinc-400 mt-0.5">
                            Enter your organizational credentials to access the vault.
                        </p>
                    </div>

                    {error && (
                        <div className="px-3 py-2 rounded bg-rose-950/60 border border-rose-800/80 text-rose-300 text-xs">
                            {error}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-300">Work Email</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-300">Password</label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-white hover:bg-zinc-200 text-zinc-950 font-medium py-2 rounded-md text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{submitting ? 'Authenticating...' : 'Sign in to Workspace'}</span>
                    </button>
                </form>
            </div>
        </div>
    );
}