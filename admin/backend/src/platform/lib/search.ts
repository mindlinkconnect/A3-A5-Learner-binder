import prisma from './prisma.js';
import { config } from '../config/index.js';
import { getOrgContext } from '../core/org/context.js';
// What the header search covers, keyed by the model a route's code/path names.
// scope `company`: the row's company_id is the active company's (or shared, null).
// scope `member`: the row is (or belongs to) a user of the active company; without a company, the caller's own only.
// recordPage: the route has a page per row (<route>/<perm>/<id>); otherwise a hit opens the route's page.
export const SEARCH_MODELS: Record<string, { delegate: string; fields: string[]; scope?: 'company' | 'member'; recordPage?: boolean }> = {
    user:               { delegate: 'user', fields: ['first_name', 'last_name', 'email', 'username', 'mobile_number'], scope: 'member', recordPage: true },
    securityrole:       { delegate: 'securityRole', fields: ['name'], scope: 'company' },
    securitypermission: { delegate: 'securityPermission', fields: ['name'], scope: 'company' },
    securitygroup:      { delegate: 'securityGroup', fields: ['name', 'domain'] },
    securityroute:      { delegate: 'securityRoute', fields: ['name', 'route_path', 'route_code'] },
    branch:             { delegate: 'branch', fields: ['name', 'code', 'address'], scope: 'company' },
    payment:            { delegate: 'payment', fields: ['reference', 'notes', 'currency'], scope: 'member' },
};
const MEMBERSHIPS = { company_roles: { select: { company_id: true } } };
const ALIASES: Record<string, string> = { users: 'user', branches: 'branch', payments: 'payment', roles: 'securityrole', routes: 'securityroute' };
export interface SearchHit { model: string; row: Record<string, any>; key: string; score: number }
export function searchModelOf(...names: (string | null | undefined)[]): string | null {
    for (const name of names) {
        const c = name?.split('/').pop()?.toLowerCase().replace(/[^a-z]/g, '') ?? '';
        const model = ALIASES[c] ?? c;
        if (Object.hasOwn(SEARCH_MODELS, model)) return model;
    }
    return null;
}
// The caller's pages (their readable routes, already scoped to the subdomain) whose name or path has the term; exact, then prefix matches first.
export function matchPages<T extends { route: { name: string | null; route_path: string | null } }>(term: string, access: T[], limit = 5): T[] {
    const q = term.toLowerCase();
    const rank = (a: T) => { const n = a.route.name?.toLowerCase() ?? ''; return n === q ? 0 : n.startsWith(q) ? 1 : 2; };
    return access
        .filter((a) => a.route.route_path && [a.route.name, a.route.route_path].some((v) => v?.toLowerCase().includes(q)))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, limit);
}
const selectOf = (model: string) => {
    const spec = SEARCH_MODELS[model];
    return {
        ...Object.fromEntries(['id', ...spec.fields].map((f) => [f, true])),
        ...(spec.scope === 'company' && { company_id: true }),
        ...(model === 'user' && MEMBERSHIPS),
        ...(model === 'payment' && { user_id: true, user: { select: MEMBERSHIPS } }),
    };
};
// A user row is its own owner; other member-scoped rows (payments) belong to their user_id.
const ownerOf = (model: string, r: Record<string, any>) => (model === 'user' ? r.id : r.user_id) ?? null;
function dbScope(model: string, companyId: string | null, userId: string | null) {
    const { scope } = SEARCH_MODELS[model];
    if (scope === 'company') return companyId ? { OR: [{ company_id: companyId }, { company_id: null }] } : { company_id: null };
    if (scope !== 'member') return {};
    const members = companyId ? { company_roles: { some: { company_id: companyId } } } : { id: userId ?? '' };
    return model === 'user' ? members : { user: members };
}
async function es(method: string, path: string, body?: unknown, timeout = 60_000) {
    const { url, apiKey } = config.elasticsearch;
    const ndjson = typeof body === 'string';
    let res: globalThis.Response;
    try {
        res = await fetch(`${url}${path}`, {
            method,
            headers: { 'content-type': ndjson ? 'application/x-ndjson' : 'application/json', ...(apiKey && { Authorization: `ApiKey ${apiKey}` }) },
            body: body === undefined ? undefined : ndjson ? body : JSON.stringify(body),
            signal: AbortSignal.timeout(timeout),
        });
    } catch (e: any) {
        throw new Error(`Elasticsearch unreachable at ${url}: ${e?.cause?.message ?? e?.message}`);
    }
    const json: any = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Elasticsearch: HTTP ${res.status} ${json?.error?.type ?? ''} ${json?.error?.reason ?? ''}`.trim());
    return json;
}
export async function ensureIndex() {
    const { index } = config.elasticsearch;
    await es('PUT', `/${index}`, {}).catch((e) => { if (!e.message.includes('resource_already_exists')) throw e; });
    // Put on every run, so fields added here reach an index made by an older version before any doc maps them as text.
    await es('PUT', `/${index}/_mapping`, {
        // Every searchable field matches as you type (prefixes), whichever model it comes from.
        dynamic_templates: [{ fields: { path_match: 'f.*', match_mapping_type: 'string', mapping: { type: 'search_as_you_type' } } }],
        properties: {
            model: { type: 'keyword' }, record_id: { type: 'keyword' }, company_id: { type: 'keyword' },
            company_ids: { type: 'keyword' }, owner_id: { type: 'keyword' }, synced_at: { type: 'long' },
        },
    });
}
export async function indexRows(model: string, rows: Record<string, any>[], syncedAt = Date.now()) {
    if (!rows.length) return;
    const { index } = config.elasticsearch;
    const spec = SEARCH_MODELS[model];
    const body = rows.flatMap((r) => [
        { index: { _index: index, _id: `${model}:${r.id}` } },
        {
            model, record_id: r.id, company_id: r.company_id ?? null, synced_at: syncedAt,
            // Member-scoped rows: the companies their user belongs to, and that user.
            ...(spec.scope === 'member' && {
                company_ids: (r.company_roles ?? r.user?.company_roles ?? []).map((m: any) => m.company_id),
                owner_id: ownerOf(model, r),
            }),
            f: Object.fromEntries(spec.fields.filter((k) => r[k] != null).map((k) => [k, String(r[k])])),
        },
    ].map((l) => JSON.stringify(l))).join('\n') + '\n';
    const res = await es('POST', '/_bulk', body);
    if (res.errors) throw new Error(`Elasticsearch bulk: ${res.items.find((i: any) => i.index?.error)?.index.error.reason}`);
}
// ponytail: full resync of every model each run; fine for admin-sized tables. Index on write (or by updated_at) once they grow.
export async function syncSearchIndex() {
    const { index } = config.elasticsearch;
    const run = Date.now();
    await ensureIndex();
    for (const [model, spec] of Object.entries(SEARCH_MODELS)) {
        for (let cursor: string | undefined; ;) {
            const rows = await (prisma as any)[spec.delegate].findMany({
                select: selectOf(model), take: 1000, orderBy: { id: 'asc' }, ...(cursor && { skip: 1, cursor: { id: cursor } }),
            });
            if (!rows.length) break;
            await indexRows(model, rows, run);
            cursor = rows.at(-1).id;
        }
    }
    // Docs this run didn't touch are rows deleted since the last one.
    await es('POST', `/${index}/_refresh`);
    await es('POST', `/${index}/_delete_by_query?conflicts=proceed`, { query: { range: { synced_at: { lt: run } } } });
}
export function startSearchSync() {
    if (!config.elasticsearch.url) return;
    let running = false;
    const run = () => {
        if (running) return;
        running = true;
        syncSearchIndex()
            .catch((e) => console.error('Search index sync failed:', e.message))
            .finally(() => { running = false; });
    };
    run();
    setInterval(run, config.elasticsearch.syncSeconds * 1000).unref();
}
// Top 3 matches per model, only from `models` (the ones the caller may read), each row kept to its model's scope.
export async function searchRecords(term: string, models: string[]): Promise<SearchHit[]> {
    if (!config.elasticsearch.url) return searchDb(term, models);
    try {
        return await searchEs(term, models);
    } catch (e: any) {
        console.error('Elasticsearch search failed, searching the database:', e.message);
        return searchDb(term, models);
    }
}
async function searchEs(term: string, models: string[]): Promise<SearchHit[]> {
    const { companyId, userId } = getOrgContext();
    const withScope = (scope?: string) => ({ terms: { model: models.filter((m) => SEARCH_MODELS[m].scope === scope) } });
    const companyOk = { bool: { should: [
        { bool: { must_not: { exists: { field: 'company_id' } } } },
        ...(companyId ? [{ term: { company_id: companyId } }] : []),
    ] } };
    const memberOk = companyId ? { term: { company_ids: companyId } } : { term: { owner_id: userId ?? '' } };
    const fields = [...new Set(models.flatMap((m) => SEARCH_MODELS[m].fields))];
    const res = await es('POST', `/${config.elasticsearch.index}/_search`, {
        size: models.length,
        _source: false,
        query: { bool: {
            filter: [{ bool: { should: [
                withScope(undefined),
                { bool: { filter: [withScope('company'), companyOk] } },
                { bool: { filter: [withScope('member'), memberOk] } },
            ] } }],
            // Prefix match as you type, plus typo tolerance on whole words; named by field so a hit says what matched.
            should: fields.map((f) => ({ bool: { _name: f, should: [
                { match_bool_prefix: { [`f.${f}`]: term } },
                { match: { [`f.${f}`]: { query: term, fuzziness: 'AUTO' } } },
            ] } })),
            minimum_should_match: 1,
        } },
        collapse: { field: 'model', inner_hits: { name: 'top', size: 3, _source: true } },
    }, 3_000);
    return res.hits.hits.flatMap((group: any) => group.inner_hits.top.hits.hits.map((h: any) => {
        const spec = SEARCH_MODELS[h._source.model];
        const matched: string[] = h.matched_queries ?? [];
        return {
            model: h._source.model,
            row: { id: h._source.record_id, ...h._source.f },
            key: spec.fields.find((f) => matched.includes(f)) ?? '',
            score: h._score ?? 0,
        };
    }));
}
async function searchDb(term: string, models: string[]): Promise<SearchHit[]> {
    const { companyId, userId } = getOrgContext();
    const lower = term.toLowerCase();
    const hits = await Promise.all(models.map(async (model) => {
        const spec = SEARCH_MODELS[model];
        const rows: any[] = await (prisma as any)[spec.delegate].findMany({
            where: { OR: spec.fields.map((f) => ({ [f]: { contains: term } })), AND: [dbScope(model, companyId, userId)] },
            select: selectOf(model), take: 3,
        }).catch(() => []);
        return rows.map((row) => ({ model, row, key: spec.fields.find((f) => String(row[f] ?? '').toLowerCase().includes(lower)) ?? '', score: 0 }));
    }));
    return hits.flat();
}
