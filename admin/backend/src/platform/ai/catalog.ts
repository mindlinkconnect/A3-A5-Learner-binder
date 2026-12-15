export type ProviderCategory = 'oauth' | 'api_key' | 'local';
export interface CatalogProvider {
    id: string;
    name: string;
    category: ProviderCategory;
    /** oauth: device = enter a code on the vendor's site; browser = the vendor's sign-in page redirects back */
    login?: 'device' | 'browser';
    /** oauth: the account you sign in with */
    account?: string;
    /** api_key/local: OpenAI-style base URL (includes /v1) */
    base_url: string;
}
// Subscription logins mirror OmniRoute (src/lib/oauth/providers/*). Claude Code is left out on purpose: Anthropic
// doesn't allow third-party apps to use or store Claude.ai logins — Claude models go through an Anthropic API key.
export const CATALOG: CatalogProvider[] = [
    { id: 'anthropic', name: 'Anthropic', category: 'api_key', base_url: 'https://api.anthropic.com/v1' },
    { id: 'antigravity', name: 'Antigravity', category: 'oauth', login: 'browser', account: 'Google', base_url: '' },
    { id: 'kiro', name: 'Kiro', category: 'oauth', login: 'device', account: 'AWS Builder ID', base_url: '' },
    { id: 'github-copilot', name: 'GitHub Copilot', category: 'oauth', login: 'device', account: 'GitHub', base_url: '' },
    { id: 'ollama', name: 'Ollama', category: 'local', base_url: 'http://localhost:11434/v1' },
    { id: 'lmstudio', name: 'LM Studio', category: 'local', base_url: 'http://localhost:1234/v1' },
    { id: 'vllm', name: 'vLLM', category: 'local', base_url: 'http://localhost:8000/v1' },
    { id: 'llamacpp', name: 'llama.cpp', category: 'local', base_url: 'http://localhost:8080/v1' },
];
export interface TestResult {
    status: 'connected' | 'error';
    message: string;
    /** Model ids, when the provider lists them */
    models?: string[];
    /** The HTTP status of a failed request */
    http_status?: number;
}
export function unreachable(err: any, seconds = 10): TestResult {
    if (err?.name === 'TimeoutError') return { status: 'error', message: `No response after ${seconds}s` };
    return { status: 'error', message: `Unreachable: ${err?.cause?.message ?? err?.message ?? err}` };
}
/** fetch + JSON, with any failure (HTTP error, timeout, refused) turned into an error TestResult. */
async function request(url: string, init: RequestInit, seconds: number): Promise<{ json: any; error?: undefined } | { error: TestResult }> {
    try {
        const res = await fetch(url, { ...init, signal: AbortSignal.timeout(seconds * 1000) });
        const body = await res.text();
        let json: any = null;
        try { json = JSON.parse(body); } catch { }
        if (!res.ok) {
            return { error: { status: 'error', http_status: res.status, message: `HTTP ${res.status}: ${json?.error?.message ?? json?.error ?? json?.message ?? (body.slice(0, 200) || res.statusText)}` } };
        }
        return { json };
    } catch (err) {
        return { error: unreachable(err, seconds) };
    }
}
const trimUrl = (baseUrl: string) => baseUrl.replace(/\/+$/, '');
/** GET {baseUrl}/models with the given auth headers: free, fast, and proves the endpoint answers. */
async function listModels(baseUrl: string, headers: Record<string, string>): Promise<TestResult> {
    const r = await request(`${trimUrl(baseUrl)}/models`, { headers }, 10);
    if (r.error) return r.error;
    if (!Array.isArray(r.json?.data)) return { status: 'connected', message: 'Connected' };
    const models: string[] = r.json.data.map((m: any) => String(m?.id ?? '')).filter(Boolean);
    return { status: 'connected', message: `${models.length} ${models.length === 1 ? 'model' : 'models'} available`, models };
}
/** One tiny chat request to a model: proves it actually answers (and costs a few tokens). */
export async function testModel(api: 'openai' | 'anthropic', baseUrl: string, apiKey: string | null, model: string): Promise<TestResult> {
    const anthropic = api === 'anthropic';
    const auth: Record<string, string> = anthropic
        ? { 'x-api-key': apiKey ?? '', 'anthropic-version': '2023-06-01' }
        : apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
    const started = Date.now();
    // 60s: a local model may have to load into memory first.
    const r = await request(`${trimUrl(baseUrl)}/${anthropic ? 'messages' : 'chat/completions'}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...auth },
        body: JSON.stringify({ model, max_tokens: 16, messages: [{ role: 'user', content: 'Reply with OK.' }] }),
    }, 60);
    if (r.error) return r.error;
    const reply = String((anthropic ? r.json?.content?.[0]?.text : r.json?.choices?.[0]?.message?.content) ?? '').trim();
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    return { status: 'connected', message: reply ? `${secs}s · "${reply.slice(0, 40)}"` : `${secs}s · answered` };
}
/** Local OpenAI-style server, with the optional key. */
export const testLocalServer = (baseUrl: string, apiKey: string | null) =>
    listModels(baseUrl, apiKey ? { Authorization: `Bearer ${apiKey}` } : {});
/** Ollama's cloud catalog, named the way a signed-in local server runs them: glm-5.3 → glm-5.3:cloud, gemma4:31b → gemma4:31b-cloud. */
async function ollamaCloudModels(): Promise<string[]> {
    try {
        const res = await fetch('https://ollama.com/api/tags', { signal: AbortSignal.timeout(10_000) });
        const json: any = res.ok ? await res.json() : null;
        return (Array.isArray(json?.models) ? json.models : [])
            .map((m: any) => String(m?.name ?? ''))
            .filter(Boolean)
            .map((n: string) => (n.includes(':') ? `${n}-cloud` : `${n}:cloud`));
    } catch {
        return []; // offline: local models only
    }
}
/** Ollama: the local server's pulled models, plus the cloud models it can run once signed in. */
export async function testOllama(baseUrl: string, apiKey: string | null): Promise<TestResult> {
    const [local, cloud] = await Promise.all([testLocalServer(baseUrl, apiKey), ollamaCloudModels()]);
    if (local.status === 'error' || cloud.length === 0) return local;
    const models = [...new Set([...(local.models ?? []), ...cloud])];
    return { ...local, message: `${local.models?.length ?? 0} local · ${models.length - (local.models?.length ?? 0)} cloud models`, models };
}
/** Anthropic API: the same model listing, authenticated with x-api-key. */
export const testAnthropic = (baseUrl: string, apiKey: string) =>
    listModels(baseUrl, { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' });
