import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { motion } from 'framer-motion';
import { UserPlus, Loader2, AlertCircle, Fingerprint, Eye, EyeOff } from 'lucide-react';
import { postLoginRedirect } from '../../../lib/post-login';
import { Button, Input } from '@headlessui/react';
import { btnPrimary, inputCls, labelCls } from '@tracker/ui/lib/ui.ts';
import { cn } from '@tracker/ui/lib/utils.ts';
import { OAuthButtons } from '../login/OAuthButtons';
import { Recaptcha } from '../../form/Recaptcha';
import { api } from '@tracker/ui/lib/api.ts';
import { AppPicker, PickedApps, useAppChoice } from '../AppPicker';
const signupSchema = z.object({
    first_name: z.string().min(1, 'First name is required'),
    last_name: z.string().min(1, 'Last name is required'),
    username: z.string().min(3, 'Username must be at least 3 characters'),
    email: z.string().email('Please enter a valid email address'),
    company_name: z.string().optional(),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
});
type SignupFormValues = z.infer<typeof signupSchema>;
const REGISTER_MUTATION = `
  mutation Register($email: String!, $password: String!, $username: String!, $first_name: String!, $last_name: String!, $company_name: String, $group_ids: [String!], $site_code: String) {
    register(email: $email, password: $password, username: $username, first_name: $first_name, last_name: $last_name, company_name: $company_name, group_ids: $group_ids, site_code: $site_code) {
      token
      user {
        id
        email
        firstName
        lastName
        role_id
      }
    }
  }
`;
export function SignupForm() {
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [captchaEnabled, setCaptchaEnabled] = useState(false);
    const choice = useAppChoice(true);
    const handleCaptchaVerify = (token: string | null) => {
        setCaptchaEnabled(true);
        setCaptchaToken(token);
    };
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<SignupFormValues>({
        resolver: zodResolver(signupSchema),
    });
    const onSubmit = async (data: SignupFormValues) => {
        setError(null);
        if (captchaEnabled && !captchaToken) {
            setError('Please complete the CAPTCHA verification.');
            return;
        }
        try {
            const response = await api.post('/graphql', {
                query: REGISTER_MUTATION,
                variables: {
                    email: data.email,
                    password: data.password,
                    username: data.username,
                    first_name: data.first_name,
                    last_name: data.last_name,
                    // Through a school's link they join that school, not a workspace of their own
                    company_name: choice.site ? null : data.company_name?.trim() || null,
                    group_ids: choice.picked.map((a) => a.id),
                    site_code: choice.site?.code ?? null,
                },
            });
            if (response.data.errors) {
                throw new Error(response.data.errors[0]?.message || 'Registration failed');
            }
            const { token, user } = response.data.data.register;
            await postLoginRedirect(token, user.role_id, user);
        } catch (err: any) {
            const message = err?.response?.data?.errors?.[0]?.message || err.message || 'Server error occurred';
            setError(message);
        }
    };
    if (!choice.done) {
        return (
            <AppPicker
                choice={choice}
                multiple
                footer={
                    <p className="text-center text-sm text-muted-foreground">
                        Already have an account?{' '}
                        <a href={`/login${choice.site ? `?site=${choice.site.code}` : ""}`} className="font-medium text-primary hover:text-primary/80 hover:underline">Sign in</a>
                    </p>
                }
            />
        );
    }
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="w-full max-w-md p-8 bg-card backdrop-blur-xl border border-border shadow-2xl rounded-3xl"
        >
            <div className="flex flex-col items-center justify-center mb-8 text-center">
                <div className="p-3 mb-4 text-primary bg-primary/10 border border-primary/20 rounded-2xl shadow-sm">
                    <Fingerprint className="w-8 h-8" />
                </div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Create account</h1>
                <p className="mt-2 text-sm text-muted-foreground">Fill in your details to get started</p>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                {error && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="flex items-center p-4 text-sm text-destructive bg-destructive/10 rounded-xl border border-destructive/30"
                    >
                        <AlertCircle className="w-4 h-4 mr-2 shrink-0" />
                        <span>{error}</span>
                    </motion.div>
                )}
                <PickedApps choice={choice} />
                <OAuthButtons onError={setError} top />
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <label className={labelCls} htmlFor="first_name">First name</label>
                        <Input
                            id="first_name"
                            placeholder="John"
                            {...register('first_name')}
                            invalid={!!errors.first_name}
                            className={inputCls}
                        />
                        {errors.first_name && (
                            <p className="text-xs font-medium text-destructive">{errors.first_name.message}</p>
                        )}
                    </div>
                    <div className="space-y-2">
                        <label className={labelCls} htmlFor="last_name">Last name</label>
                        <Input
                            id="last_name"
                            placeholder="Doe"
                            {...register('last_name')}
                            invalid={!!errors.last_name}
                            className={inputCls}
                        />
                        {errors.last_name && (
                            <p className="text-xs font-medium text-destructive">{errors.last_name.message}</p>
                        )}
                    </div>
                </div>
                <div className="space-y-2">
                    <label className={labelCls} htmlFor="username">Username</label>
                    <Input
                        id="username"
                        placeholder="johndoe"
                        {...register('username')}
                        invalid={!!errors.username}
                            className={inputCls}
                    />
                    {errors.username && (
                        <p className="text-xs font-medium text-destructive">{errors.username.message}</p>
                    )}
                </div>
                <div className="space-y-2">
                    <label className={labelCls} htmlFor="email">Email address</label>
                    <Input
                        id="email"
                        type="email"
                        placeholder="name@example.com"
                        {...register('email')}
                        invalid={!!errors.email}
                            className={inputCls}
                    />
                    {errors.email && (
                        <p className="text-xs font-medium text-destructive">{errors.email.message}</p>
                    )}
                </div>
                {!choice.site && <div className="space-y-2">
                    <label className={labelCls} htmlFor="company_name">Company name <span className="font-normal text-muted-foreground">(optional)</span></label>
                    <Input
                        id="company_name"
                        placeholder="Acme Inc."
                        {...register('company_name')}
                        invalid={!!errors.company_name}
                            className={inputCls}
                    />
                    <p className="text-xs text-muted-foreground">
                        Name a company to start your own workspace — you'll be its administrator.
                        Leave blank if you're joining an existing company.
                    </p>
                    {errors.company_name && (
                        <p className="text-xs font-medium text-destructive">{errors.company_name.message}</p>
                    )}
                </div>}
                <div className="space-y-2">
                    <label className={labelCls} htmlFor="password">Password</label>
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
                <div className="space-y-2">
                    <label className={labelCls} htmlFor="confirmPassword">Confirm password</label>
                    <div className="relative">
                        <Input
                            id="confirmPassword"
                            type={showConfirm ? 'text' : 'password'}
                            placeholder="••••••••"
                            {...register('confirmPassword')}
                            invalid={!!errors.confirmPassword}
                            className={cn(inputCls, 'pr-10')}
                        />
                        <button
                            type="button"
                            onClick={() => setShowConfirm((v) => !v)}
                            aria-label={showConfirm ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-muted-foreground/75"
                            tabIndex={-1}
                        >
                            {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                    </div>
                    {errors.confirmPassword && (
                        <p className="text-xs font-medium text-destructive">{errors.confirmPassword.message}</p>
                    )}
                </div>
                <Recaptcha onVerify={handleCaptchaVerify} />
                <Button
                    type="submit"
                    disabled={isSubmitting}
                    className={cn(btnPrimary, 'w-full h-12 text-base shadow-lg shadow-primary/25')}
                >
                    {isSubmitting ? (
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    ) : (
                        <UserPlus className="w-5 h-5 mr-2" />
                    )}
                    {isSubmitting ? 'Creating account...' : 'Sign Up'}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                    Already have an account?{' '}
                    <a href={`/login${choice.site ? `?site=${choice.site.code}` : ""}`} className="font-medium text-primary hover:text-primary/80 hover:underline">
                        Sign in
                    </a>
                </p>
            </form>
        </motion.div>
    );
}
