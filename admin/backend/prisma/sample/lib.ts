// Sample data for manual testing, one seed per app (prisma/sample/<app>.ts), each made through the GraphQL API as that
// app's account from prisma/seed-account.ts, so every record follows the same rules (stock ledger, journal posting,
// payroll) as one entered on its page. All of it lands in the accounts' shared company, so all@ sees every app.
// With the backend up: npm run prisma:seed:<app> as that app's account (office, finance, ops, sales, pos, hr, binder,
// mcp), or npm run prisma:seed:all for every app at once as the all-apps account (sample/all.ts).
// Each section skips itself when its records exist, and skips (not fails) when another app's data it needs is missing.
// This file: sign in as a seeded account, call the API as it, and run and report the sections.
import 'dotenv/config';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, Kind, type OperationDefinitionNode } from 'graphql';
import routes from '../../../frontend/src/ui/lib/api-routes.json' with { type: 'json' };
// The gateway: each operation goes to /<app>/graphql of the app that serves its fields (the frontend's route table).
export const API = process.env.SAMPLE_API_URL ?? 'http://localhost:4000';
const ROUTES = routes as Record<string, Record<string, string[]>>;
function appFor(query: string) {
    const op = parse(query).definitions.find((d): d is OperationDefinitionNode => d.kind === Kind.OPERATION_DEFINITION)!;
    const byField = ROUTES[op.operation === 'mutation' ? 'Mutation' : 'Query'];
    const apps = new Set(op.selectionSet.selections.map((s) => (s.kind === Kind.FIELD ? byField[s.name.value]?.[0] : undefined) ?? 'admin'));
    // shortcut: one app per operation (the samples never mix), split it like api-routing.ts if one ever does.
    if (apps.size > 1) throw new Error(`one operation asks several apps (${[...apps].join(', ')}): split it`);
    return [...apps][0];
}
export const PASSWORD = process.env.SEED_ACCOUNT_PASSWORD ?? 'password123';
export const COMPANY = process.env.SEED_ACCOUNT_COMPANY ?? 'Demo Company';
export const DOMAIN = 'workstation.local';
// Payroll rules to load: PH, SG or GB (modules/hr/presets.ts).
export const HR_COUNTRY = process.env.SAMPLE_HR_COUNTRY ?? 'PH';
export type Session = { email: string; token: string; company: string; team: string | null };
export async function call(s: Pick<Session, 'token'> & Partial<Session>, query: string, variables?: Record<string, unknown>) {
    const res = await fetch(`${API}/${appFor(query)}/graphql`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            ...(s.token ? { authorization: `Bearer ${s.token}` } : {}),
            ...(s.company ? { 'x-company-id': s.company } : {}),
            ...(s.team ? { 'x-branch-id': s.team } : {}),
        },
        body: JSON.stringify({ query, variables }),
    });
    // Each server allows 50 requests in 10 s per address (lib/monitoring.ts): wait the window out and ask again.
    if (res.status === 429) { await sleep((Number(res.headers.get('ratelimit-reset')) || 10) * 1000); return call(s, query, variables); }
    const body: any = await res.json().catch(() => ({ errors: [{ message: `HTTP ${res.status}` }] }));
    if (body.errors?.length) throw new Error(body.errors.map((e: any) => e.message).join('; '));
    if (!body.data) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body.data;
}
export async function signIn(user: string): Promise<Session> {
    const email = `${user}@${DOMAIN}`;
    const { login } = await call({ token: '' }, 'mutation($i: String!, $p: String!) { login(identifier: $i, password: $p) { token requires2fa } }', { i: email, p: PASSWORD });
    if (!login?.token || login.requires2fa) throw new Error(`${email} can't sign in without 2FA`);
    const { orgCompanies } = await call({ token: login.token }, '{ orgCompanies { id name } }');
    const company = orgCompanies.find((c: any) => c.name === COMPANY);
    if (!company) throw new Error(`${email} isn't in "${COMPANY}": run prisma/seed-account.ts first`);
    const { myTeams } = await call({ token: login.token, company: company.id }, '{ myTeams { id name } }');
    return { email, token: login.token, company: company.id, team: myTeams[0]?.id ?? null };
}
export const failures: string[] = [];
/** Thrown when another app's sample data this section builds on isn't there yet: skipped, not failed. */
export class NeedsSeed extends Error {}
export const skipped: string[] = [];
export async function section(name: string, done: () => Promise<boolean>, make: () => Promise<void>) {
    try {
        if (await done()) return console.log(`  ${name}: already there`);
        await make();
        console.log(`  ${name}: added`);
    } catch (e: any) {
        if (e instanceof NeedsSeed) {
            skipped.push(`${name}: ${e.message}`);
            return console.log(`  ${name}: skipped — ${e.message}`);
        }
        failures.push(`${name}: ${e.message}`);
        console.log(`  ${name}: FAILED — ${e.message}`);
    }
}
/** NeedsSeed unless the Office seed's approval workflow for this document type exists (submitting needs one). */
export async function needWorkflow(s: Session, documentType: string) {
    const { workflowDefinitions } = await call(s, '{ workflowDefinitions { document_type } }');
    if (!workflowDefinitions.some((d: any) => d.document_type === documentType)) throw new NeedsSeed(`no ${documentType} approval workflow: run the office seed first`);
}
export const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
export const at = (offsetDays: number, hhmm: string) => `${day(offsetDays)}T${hhmm}:00`;
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Approval and posting handlers run on the event bus after the request: wait for the status to settle.
export async function until<T>(read: () => Promise<T>, ok: (v: T) => boolean, what: string) {
    for (let i = 0; i < 20; i++) {
        const v = await read();
        if (ok(v)) return v;
        await sleep(250);
    }
    throw new Error(`timed out waiting for ${what}`);
}
export type Step = [app: string, run: (s: Session) => Promise<void>];
/** True when this module is the script being run (npx tsx prisma/sample/hr.ts), not imported by another. */
export const isEntry = (moduleUrl: string) => !!process.argv[1] && resolve(process.argv[1]) === fileURLToPath(moduleUrl);
/** Runs the steps in order, each signed in as its app's account (<app>@workstation.local), or all of them as
 *  `account` (e.g. all, signed up for every app), then reports and exits. */
export async function runApps(steps: Step[], account?: string) {
    console.log(`Sample data in "${COMPANY}" through ${API}: ${[...new Set(steps.map(([app]) => app))].join(', ')}`);
    const sessions = new Map<string, Session>();
    for (const [app, run] of steps) {
        const user = account ?? app;
        console.log(account ? `${app} (as ${user}@${DOMAIN})` : `${user}@${DOMAIN}`);
        let s = sessions.get(user);
        if (!s) {
            try { s = await signIn(user); } catch (e: any) { failures.push(`${user}: ${e.message}`); console.log(`  sign-in FAILED — ${e.message}`); continue; }
            sessions.set(user, s);
        }
        await run(s);
    }
    if (skipped.length) {
        console.log(`\n${skipped.length} section(s) skipped until the data they build on is seeded:`);
        for (const x of skipped) console.log(`  - ${x}`);
    }
    if (failures.length) {
        console.log(`\n${failures.length} section(s) failed; fix and run again (finished sections are skipped):`);
        for (const f of failures) console.log(`  - ${f}`);
        process.exit(1);
    }
    console.log(skipped.length
        ? '\nDone; run the seeds named above, then this again, to fill in what was skipped.'
        : '\nSample data ready. Sign in as any account from seed-account.ts (all@ sees every app).');
}
