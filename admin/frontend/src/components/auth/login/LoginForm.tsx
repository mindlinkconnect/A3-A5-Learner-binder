import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { motion } from 'framer-motion';
import { LogIn, Loader2, AlertCircle, Plug, Eye, EyeOff, Database, Wrench, Bot } from 'lucide-react';
import { Button, Input } from '@headlessui/react';
import { btnPrimary, inputCls, labelCls } from '@tracker/ui/lib/ui.ts';
import { cn } from '@tracker/ui/lib/utils.ts';
import { OAuthButtons } from './OAuthButtons';
import { useAuthStore } from '@tracker/ui/store/useAuthStore.ts';
import { db } from '../../../lib/db';
import { api } from '@tracker/ui/lib/api.ts';
import { postLoginRedirect } from '../../../lib/post-login';
import { TwoFaModal } from './TwoFaModal';
import { AppPicker, PickedApps, useAppChoice } from '../AppPicker';
const loginSchema = z.object({
    identifier: z.string().min(1, 'Email or username is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
});
type LoginFormValues = z.infer<typeof loginSchema>;
const LOGIN_MUTATION = `
  mutation Login($identifier: String!, $password: String!, $group_id: String, $site_code: String) {
    login(identifier: $identifier, password: $password, group_id: $group_id, site_code: $site_code) {
      token
      user {
        id email firstName lastName username role_id permission_id
        two_fa_enabled two_fa_method totp_verified language
      }
      requires2fa
      twoFaMethod
      challengeToken
    }
  }
`;
export function LoginForm() {
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [challenge, setChallenge] = useState<{ token: string; method: 'totp' | 'email' } | null>(null);
    const choice = useAppChoice(false);
    const { setAuth } = useAuthStore();
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<LoginFormValues>({
        resolver: zodResolver(loginSchema),
    });
    const onSubmit = async (data: LoginFormValues) => {
        setError(null);
        try {
            const response = await api.post('/graphql', {
                query: LOGIN_MUTATION,
                variables: { identifier: data.identifier, password: data.password, group_id: choice.picked[0]?.id ?? null, site_code: choice.site?.code ?? null }
            });
            if (response.data.errors) {
                throw new Error(response.data.errors[0]?.message || 'Authentication failed');
            }
            const result = response.data.data.login;
            await db.loginLogs.add({
                email: data.identifier,
                timestamp: new Date(),
                status: 'success'
            });
            if (result.requires2fa) {
                setChallenge({
                    token: result.challengeToken,
                    method: (result.twoFaMethod ?? 'email') as 'totp' | 'email',
                });
                return;
            }
            await postLoginRedirect(result.token, result.user.role_id, result.user);
            setAuth(result.user, result.token);
        } catch (err: any) {
            const message = err?.response?.data?.errors?.[0]?.message || err.message || 'Server error occurred';
            setError(message);
            await db.loginLogs.add({
                email: data.identifier,
                timestamp: new Date(),
                status: 'failed'
            });
        }
    };
    if (challenge) {
        return (
            <TwoFaModal
                challengeToken={challenge.token}
                method={challenge.method}
                onCancel={() => setChallenge(null)}
            />
        );
    }
    if (!choice.done) {
        return (
            <AppPicker
                choice={choice}
                footer={
                    <p className="text-center text-sm text-muted-foreground">
                        Don't have an account?{' '}
                        <a href={`/signup${choice.site ? `?site=${choice.site.code}` : ""}`} className="font-medium text-primary hover:text-primary/80 hover:underline">Sign up</a>
                    </p>
                }
            />
        );
    }
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="w-full max-w-md p-8 bg-card backdrop-blur-xl border border-border shadow-2xl rounded-3xl"
        >
            <div className="flex flex-col items-center justify-center mb-10 text-center">
                <div className="p-3 mb-4 text-primary bg-primary/10 border border-primary/20 rounded-2xl shadow-sm">
                    <Plug className="w-8 h-8" />
                </div>
                <span className="mb-1 text-xs font-semibold text-primary">MCP Server</span>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Sign in to your server</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    Turn your databases, APIs and AI providers into tools your agents can call
                </p>
                <ul className="flex flex-wrap justify-center gap-2 mt-4 text-xs text-muted-foreground">
                    {[
                        { icon: Database, label: 'Databases' },
                        { icon: Wrench, label: 'MCP tools' },
                        { icon: Bot, label: 'AI providers' },
                    ].map(({ icon: Icon, label }) => (
                        <li key={label} className="flex items-center gap-1.5 px-2.5 py-1 bg-card border border-border rounded-full">
                            <Icon className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                            {label}
                        </li>
                    ))}
                </ul>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                {error && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="flex items-center p-4 text-sm text-destructive bg-destructive/10 rounded-xl border border-destructive/30"
                    >
                        <AlertCircle className="w-4 h-4 mr-2" />
                        <span>{error}</span>
                    </motion.div>
                )}
                <PickedApps choice={choice} />
                <div className="space-y-2">
                    <label className={labelCls} htmlFor="identifier">Email or username</label>
                    <Input
                        id="identifier"
                        type="text"
                        placeholder="name@example.com or johndoe"
                        {...register('identifier')}
                        invalid={!!errors.identifier}
                            className={inputCls}
                    />
                    {errors.identifier && (
                        <p className="text-xs font-medium text-destructive">{errors.identifier.message}</p>
                    )}
                </div>
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className={labelCls} htmlFor="password">Password</label>
                        <a href="/reset-password" className="text-xs font-medium text-primary hover:text-primary/80 hover:underline">
                            Forgot password?
                        </a>
                    </div>
                    <div className="relative">
                        <Input
                            id="password"
                            type={showPassword ? 'text' : 'password'}
                            placeholder="••••••••"
                            {...register('password')}
                            invalid={!!errors.password}
                            className={cn(inputCls, 'pr-10')}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-muted-foreground/75"
                            tabIndex={-1}
                        >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                    </div>
                    {errors.password && (
                        <p className="text-xs font-medium text-destructive">{errors.password.message}</p>
                    )}
                </div>
                <Button
                    type="submit"
                    disabled={isSubmitting}
                    className={cn(btnPrimary, 'w-full h-12 text-base shadow-lg shadow-primary/25')}
                >
                    {isSubmitting ? (
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    ) : (
                        <LogIn className="w-5 h-5 mr-2" />
                    )}
                    {isSubmitting ? 'Authenticating...' : 'Sign In'}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                    Don't have an account?{' '}
                    <a href={`/signup${choice.site ? `?site=${choice.site.code}` : ""}`} className="font-medium text-primary hover:text-primary/80 hover:underline">
                        Sign up
                    </a>
                </p>
                <OAuthButtons onError={setError} />
            </form>
        </motion.div>
    );
}