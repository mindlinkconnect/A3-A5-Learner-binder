import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, ShieldCheck, CheckCircle2, Building2, User, Plus, X } from 'lucide-react';
import { api } from '../../../lib/api';
import { Button } from '@headlessui/react';
import { btnPrimary } from '../../../lib/ui';
import { cn } from '../../../lib/utils';
const CREATE_COMPANY_MUTATION = `
  mutation CreateCompanyWorkspace($company_name: String, $kind: String, $teams: [String!]) {
    createCompanyWorkspace(company_name: $company_name, kind: $kind, teams: $teams) {
      token
      user { id role_id }
    }
  }
`;
interface Props {
    open: boolean;
    token: string;
}
const PURPOSES = [
    { id: 'company', icon: Building2, title: 'Company', desc: 'Split data into teams — Team A, Team B, as many as you need.' },
    { id: 'individual', icon: User, title: 'Individual', desc: 'Just me — a private, single-user workspace.' },
] as const;
export function RoleSelectionModal({ open, token }: Props) {
    const [purpose, setPurpose] = useState<'company' | 'individual'>('company');
    const [mode, setMode] = useState<'create' | 'join'>('create');
    const [companyName, setCompanyName] = useState('');
    const [teams, setTeams] = useState<string[]>(['']);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const teamNames = teams.map((t) => t.trim()).filter(Boolean);
    const canCreate = (purpose === 'individual' || (companyName.trim().length > 0 && teamNames.length > 0)) && !submitting;
    const handleCreateCompany = async () => {
        if (!canCreate) return;
        setSubmitting(true);
        setError(null);
        try {
            const res = await api.post(
                '/graphql',
                { query: CREATE_COMPANY_MUTATION, variables: { company_name: purpose === 'company' ? companyName.trim() : null, kind: purpose, teams: purpose === 'company' ? teamNames : [] } },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            if (res.data.errors) throw new Error(res.data.errors[0]?.message);
            setSubmitted(true);
            setTimeout(() => window.location.reload(), 1200);
        } catch (err: any) {
            setError(err.message || 'Could not create the company. Please try again.');
            setSubmitting(false);
        }
    };
    if (!open) return null;
    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="role-modal-title"
        >
            <AnimatePresence>
                <motion.div
                    key="role-modal"
                    initial={{ opacity: 0, scale: 0.92, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: 20 }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="relative w-full max-w-md rounded-3xl bg-card backdrop-blur-xl border border-border shadow-2xl p-8 mx-4"
                >
                    {}
                    <div className="flex flex-col items-center text-center mb-8">
                        <div className="p-3 mb-4 rounded-2xl shadow-sm border text-primary bg-primary/10 border-primary/30">
                            <ShieldCheck className="w-8 h-8" />
                        </div>
                        <h2
                            id="role-modal-title"
                            className="text-2xl font-bold tracking-tight text-foreground"
                        >
                            Set up your access
                        </h2>
                        <p className="mt-2 text-sm text-muted-foreground max-w-xs">
                            How will you use this workspace? Choose a company for a team, or individual for yourself only.
                        </p>
                    </div>
                    {}
                    {submitted ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="flex flex-col items-center gap-3 py-6 text-center"
                        >
                            <CheckCircle2 className="w-14 h-14 text-success" />
                            <p className="text-lg font-semibold text-foreground">
                                {purpose === 'individual' ? 'Workspace ready!' : 'Company created!'}
                            </p>
                        </motion.div>
                    ) : (
                        <div className="space-y-5">
                            {}
                            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Purpose">
                                {PURPOSES.map(({ id, icon: Icon, title, desc }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        role="radio"
                                        aria-checked={purpose === id}
                                        onClick={() => { setPurpose(id); setError(null); }}
                                        className={`flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-colors ${
                                            purpose === id
                                                ? 'border-primary bg-primary/70 ring-2 ring-ring'
                                                : 'border-border bg-card hover:border-border'
                                        }`}
                                    >
                                        <Icon className={`w-5 h-5 ${purpose === id ? 'text-primary' : 'text-muted-foreground'}`} />
                                        <span className="text-sm font-semibold text-foreground">{title}</span>
                                        <span className="text-xs leading-snug text-muted-foreground">{desc}</span>
                                    </button>
                                ))}
                            </div>
                            {purpose === 'company' && (
                            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                                {([['create', 'Create a company'], ['join', 'Join a company']] as const).map(([m, label]) => (
                                    <button
                                        key={m}
                                        type="button"
                                        onClick={() => { setMode(m); setError(null); }}
                                        className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                                            mode === m ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            )}
                            {error && (
                                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                                    {error}
                                </div>
                            )}
                            {purpose === 'individual' ? (
                                <>
                                    <p className="text-xs text-muted-foreground">
                                        Your workspace is named after you and has no branches. Others can't join it.
                                    </p>
                                    <Button
                                        onClick={handleCreateCompany}
                                        disabled={!canCreate}
                                        className={cn(btnPrimary, 'w-full h-12 text-base shadow-lg shadow-primary/20')}
                                    >
                                        {submitting ? (
                                            <>
                                                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                                Setting up…
                                            </>
                                        ) : (
                                            <>
                                                <User className="w-5 h-5 mr-2" />
                                                Continue as individual
                                            </>
                                        )}
                                    </Button>
                                </>
                            ) : mode === 'create' ? (
                                <>
                                    <div className="space-y-1.5">
                                        <label className="block text-sm font-medium text-foreground">Company name</label>
                                        <input
                                            value={companyName}
                                            onChange={(e) => setCompanyName(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === 'Enter') handleCreateCompany(); }}
                                            placeholder="Acme Inc."
                                            autoFocus
                                            className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            You'll own this company and can invite your team.
                                        </p>
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="block text-sm font-medium text-foreground">Teams</label>
                                        <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                                            {teams.map((t, i) => (
                                                <div key={i} className="flex gap-2">
                                                    <input
                                                        value={t}
                                                        onChange={(e) => setTeams(teams.map((x, j) => (j === i ? e.target.value : x)))}
                                                        placeholder={`Team ${String.fromCharCode(65 + (i % 26))}`}
                                                        aria-label={`Team ${i + 1} name`}
                                                        maxLength={100}
                                                        className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
                                                    />
                                                    {teams.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setTeams(teams.filter((_, j) => j !== i))}
                                                            aria-label={`Remove team ${i + 1}`}
                                                            className="shrink-0 rounded-xl px-3 text-muted-foreground hover:bg-muted hover:text-destructive"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                        {teams.length < 50 && (
                                            <button
                                                type="button"
                                                onClick={() => setTeams([...teams, ''])}
                                                className="flex items-center gap-1 text-sm font-medium text-primary hover:text-primary/75"
                                            >
                                                <Plus className="w-4 h-4" /> Add team
                                            </button>
                                        )}
                                        <p className="text-xs text-muted-foreground">
                                            Each team's data is kept separate. Add at least one — you can add more later.
                                        </p>
                                    </div>
                                    <Button
                                        onClick={handleCreateCompany}
                                        disabled={!canCreate}
                                        className={cn(btnPrimary, 'w-full h-12 text-base shadow-lg shadow-primary/20 mt-2')}
                                    >
                                        {submitting ? (
                                            <>
                                                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                                Creating…
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck className="w-5 h-5 mr-2" />
                                                Create company
                                            </>
                                        )}
                                    </Button>
                                </>
                            ) : (
                                <p className="rounded-xl border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
                                    Ask the company's admin to invite you from their Members page. Then open the link in the email they send you. It expires in 8 hours.
                                </p>
                            )}
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}