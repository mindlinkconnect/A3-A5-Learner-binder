import { useState, useEffect } from 'react';
import { Loader2, CheckCircle2, Plug, CreditCard, HardDrive, MessageSquare, KeyRound } from 'lucide-react';
import { api } from '@tracker/ui/lib/api.ts';
type ProviderRow = {
    id: string;
    kind: string;
    provider: string;
    display_name: string;
    has_credentials: boolean;
    config: Record<string, any> | null;
    is_active: boolean;
    is_default: boolean;
};
type FieldDef = { key: string; label: string; secret?: boolean; placeholder?: string };
type ProviderDef = { provider: string; label: string; description: string; creds: FieldDef[]; config: FieldDef[]; implemented: boolean };
export const PROVIDER_CATALOG: Record<string, ProviderDef[]> = {
    payment: [
        { provider: 'manual', label: 'Manual', description: 'Record payments without a gateway (cash, bank transfer)', creds: [], config: [], implemented: true },
        { provider: 'paymongo', label: 'PayMongo', description: 'GCash, cards, Maya and GrabPay for PH businesses', creds: [{ key: 'secret_key', label: 'Secret key', secret: true }, { key: 'webhook_secret', label: 'Webhook secret', secret: true }], config: [], implemented: true },
        { provider: 'stripe', label: 'Stripe', description: 'International cards and wallets', creds: [{ key: 'secret_key', label: 'Secret key', secret: true }, { key: 'webhook_secret', label: 'Webhook secret', secret: true }], config: [], implemented: true },
        { provider: 'maya', label: 'Maya', description: 'Maya checkout (PayMaya)', creds: [{ key: 'public_key', label: 'Public key' }, { key: 'secret_key', label: 'Secret key', secret: true }], config: [], implemented: true },
        { provider: 'xendit', label: 'Xendit', description: 'Driver not implemented yet', creds: [], config: [], implemented: false },
        { provider: 'dragonpay', label: 'Dragonpay', description: 'Driver not implemented yet', creds: [], config: [], implemented: false },
    ],
    storage: [
        { provider: 'local', label: 'Local disk', description: 'Store files on the server (LOCAL_STORAGE_DIR)', creds: [], config: [], implemented: true },
        { provider: 's3', label: 'Amazon S3', description: 'AWS S3 bucket storage', creds: [{ key: 'access_key_id', label: 'Access key ID' }, { key: 'secret_access_key', label: 'Secret access key', secret: true }], config: [{ key: 'bucket', label: 'Bucket' }, { key: 'region', label: 'Region', placeholder: 'ap-southeast-1' }, { key: 'public_base_url', label: 'Public base URL (optional)' }], implemented: true },
        { provider: 'r2', label: 'Cloudflare R2', description: 'S3-compatible storage on Cloudflare', creds: [{ key: 'access_key_id', label: 'Access key ID' }, { key: 'secret_access_key', label: 'Secret access key', secret: true }], config: [{ key: 'bucket', label: 'Bucket' }, { key: 'endpoint', label: 'Endpoint', placeholder: 'https://<account>.r2.cloudflarestorage.com' }, { key: 'public_base_url', label: 'Public base URL (optional)' }], implemented: true },
    ],
    sms: [
        { provider: 'semaphore', label: 'Semaphore', description: 'Philippine SMS gateway', creds: [{ key: 'api_key', label: 'API key', secret: true }], config: [{ key: 'sender_name', label: 'Sender name (optional)' }], implemented: true },
        { provider: 'http', label: 'HTTP gateway', description: 'Your own gateway, e.g. an Android phone with an SMS gateway app: we POST {to, message} as JSON', creds: [{ key: 'token', label: 'Token (optional, sent as Bearer)', secret: true }], config: [{ key: 'url', label: 'Gateway URL' }, { key: 'sender_name', label: 'Sender name (optional)' }], implemented: true },
        { provider: 'twilio', label: 'Twilio', description: 'International SMS', creds: [{ key: 'account_sid', label: 'Account SID' }, { key: 'auth_token', label: 'Auth token', secret: true }], config: [{ key: 'from', label: 'From number', placeholder: '+15551234567' }], implemented: true },
    ],
};
const KINDS = [
    { kind: 'payment', label: 'Payments', icon: CreditCard },
    { kind: 'storage', label: 'Storage', icon: HardDrive },
    { kind: 'sms', label: 'SMS', icon: MessageSquare },
];
const LIST_QUERY = `query($kind: String){ integrationProviders(kind: $kind){ id kind provider display_name has_credentials config is_active is_default } }`;
const UPSERT = `mutation($kind: String!, $provider: String!, $display_name: String!, $credentials: JSON, $config: JSON, $is_active: Boolean, $is_default: Boolean){
  upsertIntegrationProvider(kind: $kind, provider: $provider, display_name: $display_name, credentials: $credentials, config: $config, is_active: $is_active, is_default: $is_default){ id }
}`;
const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then(r => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    });
function ProviderCard({ kind, def, row, onSaved }: { kind: string; def: ProviderDef; row: ProviderRow | undefined; onSaved: () => void }) {
    const [open, setOpen] = useState(false);
    const [creds, setCreds] = useState<Record<string, string>>({});
    const [config, setConfig] = useState<Record<string, string>>(
        Object.fromEntries(def.config.map(f => [f.key, String(row?.config?.[f.key] ?? '')])),
    );
    const [isDefault, setIsDefault] = useState(row?.is_default ?? false);
    const [isActive, setIsActive] = useState(row?.is_active ?? false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const filledCreds = Object.fromEntries(Object.entries(creds).filter(([, v]) => v.trim() !== ''));
            const filledConfig = Object.fromEntries(Object.entries(config).filter(([, v]) => v.trim() !== ''));
            await gql(UPSERT, {
                kind,
                provider: def.provider,
                display_name: def.label,
                credentials: Object.keys(filledCreds).length ? filledCreds : null,
                config: filledConfig,
                is_active: isActive,
                is_default: isDefault,
            });
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
            onSaved();
        } catch (e: any) {
            setError(e.message ?? 'Save failed');
        } finally {
            setSaving(false);
        }
    };
    return (
        <div className="bg-card border border-border rounded-2xl">
            <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-5 py-4 text-left">
                <div>
                    <p className="font-medium text-foreground text-sm flex items-center gap-2">
                        {def.label}
                        {row?.is_default && <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-primary/10 text-primary font-semibold uppercase">Default</span>}
                        {row?.is_active && !row?.is_default && <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-success/10 text-success font-semibold uppercase">Active</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{def.description}{row?.has_credentials ? ' — credentials configured' : ''}</p>
                </div>
                {saved ? <CheckCircle2 className="w-4 h-4 text-success" /> : <KeyRound className="w-4 h-4 text-foreground" />}
            </button>
            {open && (
                <div className="px-5 pb-4 space-y-3 border-t border-border pt-3">
                    {!def.implemented && <p className="text-xs text-warning bg-warning/10 rounded-lg px-3 py-2">This provider is listed but its driver is not implemented yet.</p>}
                    {def.creds.map(f => (
                        <div key={f.key}>
                            <label className="text-xs text-muted-foreground block mb-1">{f.label}{row?.has_credentials && ' (leave blank to keep current)'}</label>
                            <input
                                type={f.secret ? 'password' : 'text'}
                                value={creds[f.key] ?? ''}
                                placeholder={f.placeholder}
                                onChange={e => setCreds(c => ({ ...c, [f.key]: e.target.value }))}
                                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-ring"
                                autoComplete="off"
                            />
                        </div>
                    ))}
                    {def.config.map(f => (
                        <div key={f.key}>
                            <label className="text-xs text-muted-foreground block mb-1">{f.label}</label>
                            <input
                                type="text"
                                value={config[f.key] ?? ''}
                                placeholder={f.placeholder}
                                onChange={e => setConfig(c => ({ ...c, [f.key]: e.target.value }))}
                                className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                        </div>
                    ))}
                    <div className="flex items-center gap-5 pt-1">
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="rounded-md" /> Active
                        </label>
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                            <input type="checkbox" checked={isDefault} onChange={e => setIsDefault(e.target.checked)} className="rounded-md" /> Default for this kind
                        </label>
                        <button onClick={save} disabled={saving} className="ml-auto px-3 py-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg disabled:opacity-50 flex items-center gap-1.5">
                            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save
                        </button>
                    </div>
                    {error && <p className="text-xs text-destructive">{error}</p>}
                </div>
            )}
        </div>
    );
}
export function ProviderKindPanel({ kind }: { kind: string }) {
    const [rows, setRows] = useState<ProviderRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const load = () => {
        gql(LIST_QUERY, { kind })
            .then(d => { setRows(d.integrationProviders ?? []); setError(null); })
            .catch(e => { setRows([]); setError(e.message); })
            .finally(() => setLoading(false));
    };
    useEffect(() => { setLoading(true); load(); }, [kind]);
    if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
    return (
        <div className="space-y-2">
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {(PROVIDER_CATALOG[kind] ?? []).map(def => (
                <ProviderCard key={def.provider} kind={kind} def={def} row={rows.find(r => r.provider === def.provider)} onSaved={load} />
            ))}
        </div>
    );
}
export function ProvidersSettings() {
    const [kind, setKind] = useState('payment');
    return (
        <div className="max-w-xl">
            <div className="mb-6">
                <div className="flex items-center gap-2 mb-1">
                    <Plug className="w-5 h-5 text-primary" />
                    <h1 className="text-xl font-semibold text-foreground">API &amp; Integrations</h1>
                </div>
                <p className="text-sm text-muted-foreground">Configure payment, storage and SMS providers. Email is under Settings › Email. Credentials are encrypted at rest.</p>
            </div>
            <div className="flex gap-1 mb-4 bg-muted rounded-xl p-1">
                {KINDS.map(k => (
                    <button key={k.kind} onClick={() => setKind(k.kind)}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${kind === k.kind ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground/75'}`}>
                        <k.icon className="w-3.5 h-3.5" /> {k.label}
                    </button>
                ))}
            </div>
            <ProviderKindPanel kind={kind} />
        </div>
    );
}
