// Each app as its own server (docs/SERVICES-PLAN.md, phase 2). With PUBLIC_API_SERVICES=on, a GraphQL operation goes
// to the server of the app whose fields it asks for, through the gateway at PUBLIC_API_URL/<app>/graphql
// (caddy/Caddyfile.services). An operation that asks several apps (a page's own records plus Ops' customers, say) is
// sent to each of them, and the answers are merged. Off (the default), everything goes to the one combined server.
import axios, { type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { Kind, parse, print, visit, type DocumentNode, type FieldNode, type FragmentDefinitionNode, type OperationDefinitionNode, type SelectionNode } from 'graphql';
import routes from './api-routes.json';

export const SERVICES = import.meta.env.PUBLIC_API_SERVICES === 'on';

type RootType = 'Query' | 'Mutation' | 'Subscription';
const ROUTES = routes as Record<RootType, Record<string, string[]>>;
const APP_NAMES = new Set(Object.values(ROUTES).flatMap((byField) => Object.values(byField).flat()));
/** Fields no app lists (a typo, a field since removed) go here, so the error comes from a real schema. */
const DEFAULT_APP = 'admin';

/** The app whose page this is, from its subdomain (pos.example.com); fields several apps serve are asked of it first. */
export function pageApp(host: string = typeof window !== 'undefined' ? window.location.hostname : ''): string | null {
    const first = host.split('.')[0];
    return APP_NAMES.has(first) ? first : null;
}

export interface Part { app: string; query: string }

const plans = new Map<string, Part[]>();

/** Which app's server gets which part of the operation. One part keeps the query text exactly as written. */
export function planOperation(query: string, operationName?: string | null, page: string | null = pageApp()): Part[] {
    const key = `${page}\u0000${operationName ?? ''}\u0000${query}`;
    const cached = plans.get(key);
    if (cached) return cached;
    let doc: DocumentNode;
    try { doc = parse(query); } catch { return [{ app: DEFAULT_APP, query }]; } // the server reports the syntax error
    const ops = doc.definitions.filter((d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION);
    const op = operationName ? ops.find((o) => o.name?.value === operationName) : ops.length === 1 ? ops[0] : undefined;
    if (!op) return [{ app: DEFAULT_APP, query }];
    const root: RootType = op.operation === 'query' ? 'Query' : op.operation === 'mutation' ? 'Mutation' : 'Subscription';
    const ownersOf = (s: SelectionNode) => (s.kind === Kind.FIELD ? ROUTES[root][s.name.value] : undefined);
    // Fields one app serves decide the groups; a field several apps serve joins the page's app, or a group already asked.
    const groups = new Map<string, SelectionNode[]>();
    const add = (app: string, s: SelectionNode) => { const g = groups.get(app); if (g) g.push(s); else groups.set(app, [s]); };
    const shared: SelectionNode[] = [];
    for (const s of op.selectionSet.selections) {
        const owners = ownersOf(s);
        if (owners?.length === 1) add(owners[0], s);
        else if (owners) shared.push(s);
        else if (s.kind !== Kind.FIELD || (s as FieldNode).name.value !== '__typename') add(DEFAULT_APP, s); // unknown field, or a root fragment
    }
    for (const s of shared) {
        const owners = ownersOf(s)!;
        add(owners.find((a) => a === page) ?? owners.find((a) => groups.has(a)) ?? owners[0], s);
    }
    const typename = op.selectionSet.selections.filter((s) => s.kind === Kind.FIELD && s.name.value === '__typename');
    if (!groups.size) return [{ app: page ?? DEFAULT_APP, query }];
    let parts: Part[];
    if (groups.size === 1) parts = [{ app: [...groups.keys()][0], query }];
    else {
        const fragments = new Map(doc.definitions.filter((d): d is FragmentDefinitionNode => d.kind === Kind.FRAGMENT_DEFINITION).map((f) => [f.name.value, f]));
        parts = [...groups].map(([app, selections], i) => {
            const sub: OperationDefinitionNode = { ...op, selectionSet: { ...op.selectionSet, selections: i === 0 ? [...typename, ...selections] : selections } };
            // Only the variables and fragments this part uses: GraphQL refuses a document with unused ones.
            const vars = new Set<string>(), used = new Set<string>();
            const walk = (node: any) => visit(node, {
                Variable: (v) => { vars.add(v.name.value); },
                FragmentSpread: (f) => { if (!used.has(f.name.value)) { used.add(f.name.value); const def = fragments.get(f.name.value); if (def) walk(def); } },
            });
            walk(sub.selectionSet);
            for (const d of sub.directives ?? []) walk(d);
            const part: OperationDefinitionNode = { ...sub, variableDefinitions: (op.variableDefinitions ?? []).filter((v) => vars.has(v.variable.name.value)) };
            return { app, query: print({ kind: Kind.DOCUMENT, definitions: [part, ...[...used].map((n) => fragments.get(n)!).filter(Boolean)] }) };
        });
    }
    plans.set(key, parts);
    return parts;
}

type Answer = { data?: Record<string, unknown> | null; errors?: unknown[]; extensions?: unknown };
/** The answers of the parts as one: each part's fields, every error. A part with no data makes the whole null, as one server would. */
export function mergeAnswers(answers: Answer[]): Answer {
    const errors = answers.flatMap((a) => a.errors ?? []);
    const data = answers.some((a) => a.data === null || a.data === undefined) ? null : Object.assign({}, ...answers.map((a) => a.data));
    return { data, ...(errors.length ? { errors } : {}) };
}

/** POST /graphql, split by app; every other request as it is (the gateway routes it by its path). */
export function servicesAdapter(next: AxiosAdapter = axios.getAdapter(axios.defaults.adapter)): AxiosAdapter {
    return async (config: InternalAxiosRequestConfig) => {
        if (config.url !== '/graphql' || config.method !== 'post') return next(config);
        const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        const parts = planOperation(String(body?.query ?? ''), body?.operationName);
        const send = (p: Part) => next({ ...config, url: `/${p.app}/graphql`, data: JSON.stringify({ ...body, query: p.query }) });
        if (parts.length === 1) return send(parts[0]);
        // Mutations run one after another, in the order written, as one server would run them.
        const responses: AxiosResponse[] = [];
        if (/^\s*mutation\b/.test(body.query)) for (const p of parts) responses.push(await send(p));
        else responses.push(...await Promise.all(parts.map(send)));
        const answers = responses.map((r) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Answer);
        return { ...responses[0], data: mergeAnswers(answers) };
    };
}
