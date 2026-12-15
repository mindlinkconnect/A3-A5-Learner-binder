import crypto from 'node:crypto';
import type { TestResult } from './catalog.js';
/** What a sign-in stores (encrypted) in ai_provider_connections.credentials */
export type OAuthCreds = {
    access_token: string;
    refresh_token?: string;
    /** epoch ms */
    expires_at?: number;
    /** Kiro: the AWS OIDC client registered at sign-in — refreshing needs it */
    client_id?: string;
    client_secret?: string;
};
export type DeviceLogin = {
    device_code: string;
    user_code: string;
    verification_uri: string;
    interval: number;
    expires_in: number;
    client_id?: string;
    client_secret?: string;
};
export type PollResult = { status: 'pending'; interval?: number } | { status: 'done'; creds: OAuthCreds; identity?: string };
/** One allowance of a subscription. remaining: 0..1 of it left. model: set when the allowance is for one model only. */
export type Quota = { name: string; model?: string; used?: number; limit?: number; remaining: number; unlimited: boolean; resets_at?: string };
export type QuotaReport = { plan?: string; quotas: Quota[] };
type Login = {
    refresh?: (creds: OAuthCreds) => Promise<OAuthCreds>;
    test: (creds: OAuthCreds) => Promise<TestResult>;
    quota: (creds: OAuthCreds) => Promise<QuotaReport>;
};
/** Date string, or epoch seconds/ms → ISO; anything unparseable → undefined. */
const iso = (v: unknown): string | undefined => {
    if (v == null || v === '') return undefined;
    const d = new Date(typeof v === 'number' && v < 1e12 ? v * 1000 : (v as string | number));
    return Number.isNaN(+d) ? undefined : d.toISOString();
};
function counted(name: string, limit: number, used: number, resets_at?: string): Quota {
    return { name, used, limit, remaining: limit > 0 ? Math.min(1, Math.max(0, 1 - used / limit)) : 0, unlimited: false, resets_at };
}
const COPILOT_QUOTA: Record<string, string> = { premium_interactions: 'Premium requests', chat: 'Chat messages', completions: 'Code completions' };
/** copilot_internal/user → quotas. Paid plans send quota_snapshots; Free sends monthly_quotas (allowance) + limited_user_quotas (left). */
export function copilotQuotas(j: any): QuotaReport {
    const resets_at = iso(j?.quota_reset_date ?? j?.limited_user_reset_date);
    const name = (k: string) => COPILOT_QUOTA[k] ?? k;
    let quotas: Quota[] = Object.entries<any>(j?.quota_snapshots ?? {}).map(([k, s]) => s?.unlimited
        ? { name: name(k), unlimited: true, remaining: 1, resets_at }
        : counted(name(k), Number(s?.entitlement ?? 0), Number(s?.entitlement ?? 0) - Number(s?.remaining ?? 0), resets_at));
    if (!quotas.length) {
        quotas = Object.entries<any>(j?.monthly_quotas ?? {}).map(([k, limit]) =>
            counted(name(k), Number(limit), Number(limit) - Number(j?.limited_user_quotas?.[k] ?? 0), resets_at));
    }
    return { plan: `Copilot ${j?.copilot_plan ?? ''}`.trim(), quotas };
}
/** GetUsageLimits → quotas: each usage breakdown, plus its free trial while that is active. */
export function kiroQuotas(j: any): QuotaReport {
    const quotas = (Array.isArray(j?.usageBreakdownList) ? j.usageBreakdownList : []).flatMap((u: any) => {
        const name = String(u.displayName ?? u.resourceType ?? 'Requests');
        const out = [counted(name, Number(u.usageLimitWithPrecision ?? u.usageLimit ?? 0), Number(u.currentUsageWithPrecision ?? u.currentUsage ?? 0),
            iso(u.nextDateReset ?? j.nextDateReset))];
        const trial = u.freeTrialInfo;
        if (trial?.freeTrialStatus === 'ACTIVE') {
            out.push(counted(`${name} (free trial)`, Number(trial.usageLimitWithPrecision ?? trial.usageLimit ?? 0),
                Number(trial.currentUsageWithPrecision ?? trial.currentUsage ?? 0), iso(trial.freeTrialExpiry)));
        }
        return out;
    });
    return { plan: j?.subscriptionInfo?.subscriptionTitle ?? 'Kiro', quotas };
}
/** fetchAvailableModels → one quota per model. Cloud Code drops remainingFraction once a model is used up. */
export function antigravityQuotas(j: any, plan?: string): QuotaReport {
    const quotas = Object.entries<any>(j?.models ?? {}).filter(([, m]) => m?.quotaInfo).map(([id, m]) => ({
        name: String(m.displayName ?? id), model: id, remaining: Number(m.quotaInfo.remainingFraction ?? 0), unlimited: false, resets_at: iso(m.quotaInfo.resetTime),
    }));
    return { plan, quotas };
}
/** Ollama's GET /api/balance → quotas: monthly credits in USD, or a legacy plan's session and weekly limits. */
export function ollamaQuotas(j: any): QuotaReport & { purchased: number } {
    const inc = j?.included ?? {};
    const legacy = (name: string, l: any): Quota[] => (Number.isFinite(l?.remaining_percent)
        ? [{ name, remaining: Math.min(1, Math.max(0, l.remaining_percent / 100)), unlimited: false, resets_at: iso(l.resets_at) }] : []);
    const quotas = [...legacy('Session', inc.session), ...legacy('Weekly', inc.weekly)];
    if (Number.isFinite(inc.allowance_usd) && Number.isFinite(inc.balance_usd)) {
        quotas.push(counted('Included credits (USD)', inc.allowance_usd, inc.allowance_usd - inc.balance_usd, iso(inc.period?.until)));
    }
    return { plan: 'Ollama Cloud', quotas, purchased: Number(j?.purchased?.balance_usd) || 0 };
}
/** Ollama Cloud's own address only: the key goes nowhere else. */
export const isOllamaCloud = (base_url: string | null) => {
    const u = URL.parse(base_url ?? '');
    return u?.protocol === 'https:' && u.host === 'ollama.com';
};
// Ollama allows 10 balance checks a minute per user, and the page can refresh every 5 seconds.
// shortcut: cached in this process per key; share the cache if several servers run.
const balances = new Map<string, { at: number; report: ReturnType<typeof ollamaQuotas> }>();
export async function ollamaBalance(api_key: string) {
    const hit = balances.get(api_key);
    if (hit && Date.now() - hit.at < 60_000) return hit.report;
    const r = await request('https://ollama.com/api/balance', { headers: { Authorization: `Bearer ${api_key}` } });
    if (!r.ok) throw new Error(`Ollama balance check failed: ${r.detail}`);
    const report = ollamaQuotas(r.json);
    balances.set(api_key, { at: Date.now(), report });
    return report;
}
type DeviceFlow = Login & {
    start: () => Promise<DeviceLogin>;
    poll: (login: DeviceLogin) => Promise<PollResult>;
};
const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
function env(name: string, provider: string): string {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`${provider} sign-in isn't set up: add ${name} to backend/.env and restart the backend`);
    return value;
}
function fail(message: string): never {
    throw new Error(message);
}
async function request(url: string, init: { headers?: Record<string, string>; json?: unknown; form?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { Accept: 'application/json', ...init.headers };
    let body: string | undefined;
    if (init.form) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        body = new URLSearchParams(init.form).toString();
    } else if (init.json !== undefined) {
        headers['Content-Type'] ??= 'application/json';
        body = JSON.stringify(init.json);
    }
    const res = await fetch(url, { method: body ? 'POST' : 'GET', headers, body, signal: AbortSignal.timeout(15_000) });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { }
    const detail = json?.error_description ?? json?.error?.message ?? json?.message
        ?? (typeof json?.error === 'string' ? json.error : null) ?? (text.slice(0, 200) || `HTTP ${res.status}`);
    return { ok: res.ok, status: res.status, json, detail: String(detail) };
}
/** RFC 8628 answers while the user hasn't approved yet */
function waiting(json: any, interval: number): PollResult | null {
    if (json?.error === 'authorization_pending') return { status: 'pending' };
    if (json?.error === 'slow_down') return { status: 'pending', interval: json.interval ?? interval + 5 };
    return null;
}
// Header profile OmniRoute sends to Copilot's internal API (open-sse/config/providerHeaderProfiles.ts).
const COPILOT_VERSION = '1.0.81-6';
const COPILOT_HEADERS = {
    'User-Agent': `GitHubCopilotChat/${COPILOT_VERSION}`,
    'Editor-Version': `copilot/${COPILOT_VERSION}`,
    'Editor-Plugin-Version': `copilot-chat/${COPILOT_VERSION}`,
    'X-GitHub-Api-Version': '2026-08-01',
};
// Copilot's chat API takes a short-lived token swapped for the GitHub one.
// ponytail: cached in process memory, so each backend restart swaps once more.
const copilotSessions = new Map<string, { token: string; api: string; exp: number }>();
/** Base URL and headers for Copilot's OpenAI-style API (/models, /chat/completions). */
export async function copilotApi(creds: OAuthCreds): Promise<{ base_url: string; headers: Record<string, string> }> {
    let s = copilotSessions.get(creds.access_token);
    if (!s || s.exp < Date.now() + 60_000) {
        const r = await request('https://api.github.com/copilot_internal/v2/token', { headers: { Authorization: `token ${creds.access_token}`, ...COPILOT_HEADERS } });
        if (!r.ok || !r.json?.token) throw new Error(`Copilot token swap failed: ${r.detail}`);
        s = { token: r.json.token, api: String(r.json.endpoints?.api ?? 'https://api.githubcopilot.com'), exp: Number(r.json.expires_at ?? 0) * 1000 };
        copilotSessions.set(creds.access_token, s);
    }
    return { base_url: s.api, headers: { Authorization: `Bearer ${s.token}`, 'Copilot-Integration-Id': 'vscode-chat', 'Openai-Intent': 'conversation-panel', ...COPILOT_HEADERS } };
}
async function copilotModels(creds: OAuthCreds): Promise<string[] | undefined> {
    try {
        const api = await copilotApi(creds);
        const r = await request(`${api.base_url}/models`, { headers: api.headers });
        const list: any[] = Array.isArray(r.json?.data) ? r.json.data : [];
        const ids = list.filter((m) => (m?.capabilities?.type ?? 'chat') === 'chat' && m?.model_picker_enabled !== false).map((m) => String(m.id));
        return ids.length ? [...new Set(ids)] : undefined;
    } catch {
        return undefined; // the sign-in still works; the model list just stays as it was
    }
}
const copilotUser = (creds: OAuthCreds) =>
    request('https://api.github.com/copilot_internal/user', { headers: { Authorization: `token ${creds.access_token}`, ...COPILOT_HEADERS } });
const githubCopilot: DeviceFlow = {
    async start() {
        const r = await request('https://github.com/login/device/code', {
            form: { client_id: env('GITHUB_OAUTH_CLIENT_ID', 'GitHub Copilot'), scope: 'read:user' },
        });
        if (!r.json?.device_code) throw new Error(`GitHub device sign-in failed: ${r.detail}`);
        return {
            device_code: r.json.device_code,
            user_code: r.json.user_code,
            verification_uri: r.json.verification_uri,
            interval: r.json.interval ?? 5,
            expires_in: r.json.expires_in ?? 900,
        };
    },
    async poll(login) {
        const r = await request('https://github.com/login/oauth/access_token', {
            form: { client_id: env('GITHUB_OAUTH_CLIENT_ID', 'GitHub Copilot'), device_code: login.device_code, grant_type: DEVICE_GRANT },
        });
        const token = r.json?.access_token;
        if (!token) return waiting(r.json, login.interval) ?? fail(`GitHub sign-in failed: ${r.detail}`);
        const me = await request('https://api.github.com/user', { headers: { Authorization: `Bearer ${token}`, 'User-Agent': COPILOT_HEADERS['User-Agent'] } });
        return { status: 'done', creds: { access_token: token }, identity: me.json?.login };
    },
    // ponytail: no refresh — the device-flow GitHub token is long-lived; a revoked one tests as an error and gets reconnected.
    async quota(creds) {
        const r = await copilotUser(creds);
        if (!r.ok) fail(`Copilot usage check failed: ${r.detail}`);
        return copilotQuotas(r.json);
    },
    async test(creds) {
        const r = await copilotUser(creds);
        if (r.status === 401) return { status: 'error', message: 'GitHub rejected the token — reconnect this account' };
        if (!r.ok) return { status: 'error', message: `No Copilot access on this GitHub account: ${r.detail}` };
        const premium = r.json?.quota_snapshots?.premium_interactions;
        const quota = premium?.unlimited ? 'unlimited premium requests'
            : premium ? `${premium.remaining}/${premium.entitlement} premium requests left` : null;
        return { status: 'connected', message: [`Copilot ${r.json?.copilot_plan ?? ''}`.trim(), quota].filter(Boolean).join(' · '), models: await copilotModels(creds) };
    },
};
const KIRO_OIDC = 'https://oidc.us-east-1.amazonaws.com';
const kiroCreds = (t: any, prev: { refresh_token?: string; client_id?: string; client_secret?: string }): OAuthCreds => ({
    access_token: t.accessToken,
    refresh_token: t.refreshToken ?? prev.refresh_token,
    expires_at: Date.now() + (t.expiresIn ?? 3600) * 1000,
    client_id: prev.client_id,
    client_secret: prev.client_secret,
});
const kiroUsage = (creds: OAuthCreds) => request('https://codewhisperer.us-east-1.amazonaws.com', {
    headers: {
        Authorization: `Bearer ${creds.access_token}`,
        'Content-Type': 'application/x-amz-json-1.0',
        'x-amz-target': 'AmazonCodeWhispererService.GetUsageLimits',
    },
    json: { origin: 'AI_EDITOR', resourceType: 'AGENTIC_REQUEST' },
});
const kiro: DeviceFlow = {
    async start() {
        // AWS Builder ID registers a public client on the fly, so Kiro needs nothing in .env.
        const reg = await request(`${KIRO_OIDC}/client/register`, {
            json: {
                clientName: 'kiro-oauth-client',
                clientType: 'public',
                scopes: ['codewhisperer:completions', 'codewhisperer:analysis', 'codewhisperer:conversations'],
                grantTypes: [DEVICE_GRANT, 'refresh_token'],
                issuerUrl: 'https://identitycenter.amazonaws.com/ssoins-722374e8c3c8e6c6',
            },
        });
        if (!reg.json?.clientId) throw new Error(`Kiro client registration failed: ${reg.detail}`);
        const dev = await request(`${KIRO_OIDC}/device_authorization`, {
            json: { clientId: reg.json.clientId, clientSecret: reg.json.clientSecret, startUrl: 'https://view.awsapps.com/start' },
        });
        if (!dev.json?.deviceCode) throw new Error(`Kiro device sign-in failed: ${dev.detail}`);
        return {
            device_code: dev.json.deviceCode,
            user_code: dev.json.userCode,
            verification_uri: dev.json.verificationUriComplete ?? dev.json.verificationUri,
            interval: dev.json.interval ?? 5,
            expires_in: dev.json.expiresIn ?? 600,
            client_id: reg.json.clientId,
            client_secret: reg.json.clientSecret,
        };
    },
    async poll(login) {
        const r = await request(`${KIRO_OIDC}/token`, {
            json: { clientId: login.client_id, clientSecret: login.client_secret, deviceCode: login.device_code, grantType: DEVICE_GRANT },
        });
        if (!r.json?.accessToken) return waiting(r.json, login.interval) ?? fail(`Kiro sign-in failed: ${r.detail}`);
        return { status: 'done', creds: kiroCreds(r.json, login) };
    },
    async refresh(creds) {
        const r = await request(`${KIRO_OIDC}/token`, {
            json: { clientId: creds.client_id, clientSecret: creds.client_secret, refreshToken: creds.refresh_token, grantType: 'refresh_token' },
        });
        // ponytail: OmniRoute re-registers the OIDC client once its secret expires (~90 days); here that means reconnecting.
        if (!r.json?.accessToken) throw new Error(`Kiro token refresh failed: ${r.detail} — reconnect this account`);
        return kiroCreds(r.json, creds);
    },
    async quota(creds) {
        const r = await kiroUsage(creds);
        if (!r.ok) fail(`Kiro usage check failed: ${r.detail}`);
        return kiroQuotas(r.json);
    },
    async test(creds) {
        const r = await kiroUsage(creds);
        if (!r.ok) return { status: 'error', message: `${r.status === 401 || r.status === 403 ? 'Kiro rejected the token' : 'Kiro usage check failed'}: ${r.detail}` };
        const usage = r.json?.usageBreakdownList?.[0];
        const plan = r.json?.subscriptionInfo?.subscriptionTitle ?? 'Kiro';
        return { status: 'connected', message: usage ? `${plan} · ${usage.currentUsageWithPrecision ?? 0}/${usage.usageLimitWithPrecision} requests used` : plan };
    },
};
const GOOGLE_SCOPES = [
    'https://www.googleapis.com/auth/cloud-platform',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
    'https://www.googleapis.com/auth/cclog',
    'https://www.googleapis.com/auth/experimentsandconfigs',
];
const googleClient = () => ({
    client_id: env('ANTIGRAVITY_OAUTH_CLIENT_ID', 'Antigravity'),
    client_secret: env('ANTIGRAVITY_OAUTH_CLIENT_SECRET', 'Antigravity'),
});
const googleCreds = (t: any, prev?: OAuthCreds): OAuthCreds => ({
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? prev?.refresh_token,
    expires_at: Date.now() + (t.expires_in ?? 3600) * 1000,
});
export const antigravity = {
    authUrl(state: string, redirect_uri: string, verifier: string) {
        return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
            client_id: googleClient().client_id,
            response_type: 'code',
            redirect_uri,
            scope: GOOGLE_SCOPES.join(' '),
            state,
            access_type: 'offline',
            prompt: 'consent',
            code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
            code_challenge_method: 'S256',
        });
    },
    async exchange(code: string, redirect_uri: string, verifier: string) {
        const r = await request('https://oauth2.googleapis.com/token', {
            form: { ...googleClient(), grant_type: 'authorization_code', code, redirect_uri, code_verifier: verifier },
        });
        if (!r.json?.access_token) throw new Error(`Google sign-in failed: ${r.detail}`);
        const me = await request('https://www.googleapis.com/oauth2/v1/userinfo?alt=json', { headers: { Authorization: `Bearer ${r.json.access_token}` } });
        return { creds: googleCreds(r.json), identity: me.json?.email as string | undefined };
    },
    async refresh(creds: OAuthCreds) {
        const r = await request('https://oauth2.googleapis.com/token', {
            form: { ...googleClient(), grant_type: 'refresh_token', refresh_token: creds.refresh_token ?? '' },
        });
        if (!r.json?.access_token) throw new Error(`Google token refresh failed: ${r.detail} — reconnect this account`);
        return googleCreds(r.json, creds);
    },
    async quota(creds: OAuthCreds): Promise<QuotaReport> {
        const load = await loadCodeAssist(creds);
        if (!load.ok) fail(`Cloud Code check failed: ${load.detail}`);
        const project = codeAssistProject(load.json);
        const r = await request('https://cloudcode-pa.googleapis.com/v1internal:fetchAvailableModels', {
            headers: { Authorization: `Bearer ${creds.access_token}` },
            json: project ? { project } : {},
        });
        if (!r.ok) fail(`Model quota check failed: ${r.detail}`);
        return antigravityQuotas(r.json, load.json?.currentTier?.name);
    },
    async test(creds: OAuthCreds): Promise<TestResult> {
        const r = await loadCodeAssist(creds);
        if (!r.ok) return { status: 'error', message: `${r.status === 401 ? 'Google rejected the token' : 'Cloud Code check failed'}: ${r.detail}` };
        const projectId = codeAssistProject(r.json);
        return { status: 'connected', message: [r.json?.currentTier?.name, projectId ? `project ${projectId}` : 'no Cloud Code project yet'].filter(Boolean).join(' · ') };
    },
};
// Cloud Code's bootstrap call (the one gemini-cli makes): proves the token and finds the account's project.
const loadCodeAssist = (creds: OAuthCreds) => request('https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist', {
    headers: { Authorization: `Bearer ${creds.access_token}` },
    json: { metadata: { ideType: 'IDE_UNSPECIFIED', platform: 'PLATFORM_UNSPECIFIED', pluginType: 'GEMINI' } },
});
const codeAssistProject = (j: any): string | undefined => {
    const p = j?.cloudaicompanionProject;
    return typeof p === 'string' ? p : p?.id;
};
export const DEVICE_LOGINS: Record<string, DeviceFlow> = { kiro, 'github-copilot': githubCopilot };
const LOGINS: Record<string, Login> = { ...DEVICE_LOGINS, antigravity };
/** Refreshes the access token when it is (about to be) expired, then asks the provider whether the login still works. */
export async function testLogin(provider: string, creds: OAuthCreds): Promise<{ result: TestResult; creds: OAuthCreds }> {
    const login = LOGINS[provider];
    if (!login) return { result: { status: 'error', message: `Unknown provider "${provider}"` }, creds };
    let current = creds;
    try {
        current = await freshCreds(login, current);
        return { result: await login.test(current), creds: current };
    } catch (err: any) {
        return { result: { status: 'error', message: String(err?.cause?.message ?? err?.message ?? err) }, creds: current };
    }
}
const freshCreds = async (login: Login, creds: OAuthCreds) =>
    login.refresh && creds.expires_at && creds.expires_at < Date.now() + 60_000 ? login.refresh(creds) : creds;
/** Like testLogin, but asks the provider how much of the subscription's allowance is left. */
export async function readQuota(provider: string, creds: OAuthCreds): Promise<{ report?: QuotaReport; error?: string; creds: OAuthCreds }> {
    const login = LOGINS[provider];
    if (!login) return { error: `Unknown provider "${provider}"`, creds };
    let current = creds;
    try {
        current = await freshCreds(login, current);
        return { report: await login.quota(current), creds: current };
    } catch (err: any) {
        return { error: String(err?.cause?.message ?? err?.message ?? err), creds: current };
    }
}
