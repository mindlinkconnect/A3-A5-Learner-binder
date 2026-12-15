// An in-memory stand-in for the Prisma client, for tests that run the real services (accounting, banking, HR...)
// without a database. It reads the models from prisma/schema/*.prisma: fields, defaults (uuid, now, literals),
// @updatedAt, unique keys and relations, and supports the query shapes the services use: where (equals, in/notIn, not,
// lt/lte/gt/gte, contains/startsWith/endsWith, AND/OR/NOT, relation filters incl. some/every/none), include/select,
// orderBy, take/skip, create (nested create / connect), createMany, update/updateMany (set, increment, decrement...),
// upsert, delete/deleteMany, count, aggregate and groupBy (_sum/_count/_min/_max/_avg), $transaction and $queryRaw
// (returns []). Decimals are plain numbers. Not a full Prisma: just enough to exercise the business logic honestly.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

type Field = { name: string; type: string; list: boolean; optional: boolean; isModel: boolean; default?: () => unknown; updatedAt?: boolean; unique?: boolean; relation?: { fields: string[]; references: string[]; name?: string; cascade?: boolean } };
type Model = { name: string; fields: Map<string, Field>; uniques: string[][] };
const SCALARS = new Set(['String', 'Int', 'BigInt', 'Float', 'Decimal', 'Boolean', 'DateTime', 'Json', 'Bytes']);

// Other apps' tables that admin's platform helpers read in those apps' databases: not admin's schema, but its tests need them
const APP_TABLES = path.join(process.cwd(), 'tests/fixtures/app-tables');
function parseSchemas(dir: string) {
    const src = [dir, APP_TABLES].filter((d, i) => i === 0 || existsSync(d))
        .flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.prisma')).map((f) => readFileSync(path.join(d, f), 'utf8'))).join('\n');
    const enums = new Set([...src.matchAll(/^enum\s+(\w+)/gm)].map((m) => m[1]));
    const models = new Map<string, Model>();
    for (const m of src.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
        const model: Model = { name: m[1], fields: new Map(), uniques: [['id']] };
        for (const raw of m[2].split('\n')) {
            const line = raw.replace(/\/\/.*$/, '').trim();
            if (!line) continue;
            const block = /^@@(unique|id)\(\[([^\]]+)\]/.exec(line);
            if (block) { model.uniques.push(block[2].split(',').map((s) => s.trim())); continue; }
            const f = /^(\w+)\s+(\w+)(\[\])?(\?)?(.*)$/.exec(line);
            if (!f) continue;
            const [, name, type, list, optional, rest] = f;
            const field: Field = { name, type, list: !!list, optional: !!optional, isModel: !SCALARS.has(type) && !enums.has(type) };
            if (/@unique\b/.test(rest)) { field.unique = true; model.uniques.push([name]); }
            if (/@updatedAt\b/.test(rest)) field.updatedAt = true;
            const def = /@default\((.*?)\)(\s|$)/.exec(rest);
            if (def) {
                const v = def[1];
                if (/^(uuid|cuid)\(/.test(v)) field.default = () => randomUUID();
                else if (/^now\(/.test(v)) field.default = () => new Date();
                else if (/^autoincrement\(/.test(v)) { let n = 0; field.default = () => ++n; }
                else if (v === 'true' || v === 'false') field.default = () => v === 'true';
                else if (/^"/.test(v)) field.default = () => JSON.parse(v);
                else if (/^-?\d+(\.\d+)?$/.test(v)) field.default = () => Number(v);
                else if (/^\w+$/.test(v)) field.default = () => v; // enum value
            }
            const rel = /@relation\(([^)]*)\)/.exec(rest);
            if (rel) {
                const fields = /fields:\s*\[([^\]]*)\]/.exec(rel[1]);
                const refs = /references:\s*\[([^\]]*)\]/.exec(rel[1]);
                const relName = /"([^"]+)"/.exec(rel[1]) ?? /name:\s*"([^"]+)"/.exec(rel[1]);
                field.relation = { fields: fields ? fields[1].split(',').map((s) => s.trim()) : [], references: refs ? refs[1].split(',').map((s) => s.trim()) : [], name: relName?.[1], cascade: /onDelete:\s*Cascade/.test(rel[1]) };
            }
            model.fields.set(name, field);
        }
        models.set(model.name, model);
    }
    return models;
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
const cmp = (a: any, b: any) => {
    const x = a instanceof Date ? a.getTime() : a, y = b instanceof Date ? b.getTime() : b;
    if (x === y) return 0;
    if (x === null || x === undefined) return -1;
    if (y === null || y === undefined) return 1;
    return x < y ? -1 : 1;
};
const same = (a: any, b: any) => (a instanceof Date || b instanceof Date ? cmp(a, b) === 0 : a === b || (a == null && b == null));
const clone = <T>(v: T): T => (v instanceof Date ? (new Date(v.getTime()) as any) : Array.isArray(v) ? (v.map(clone) as any) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as any : v);
/** Prisma Decimal inputs (Decimal.js or strings) become numbers */
const plainValue = (v: any) => (v && typeof v === 'object' && typeof v.toNumber === 'function' ? v.toNumber() : v);

// An app split out of Tracker reads the schema from the platform package it installs: its code still runs on
// platform's schema until it moves to its own database (its own prisma/schema is that database's, not yet in use).
const SCHEMA_DIR = ['node_modules/@tracker/platform/prisma/schema', 'prisma/schema'].map((d) => path.join(process.cwd(), d)).find((d) => existsSync(d)) ?? path.join(process.cwd(), 'prisma/schema');
export function memoryPrisma(schemaDir = SCHEMA_DIR) {
    const models = parseSchemas(schemaDir);
    const byAccessor = new Map([...models.values()].map((m) => [lower(m.name), m]));
    const tables = new Map<string, any[]>([...models.keys()].map((k) => [k, []]));
    const rows = (model: string) => tables.get(model)!;

    /** For a relation field on `model`: the other model and how rows join */
    function relation(model: Model, f: Field) {
        const other = models.get(f.type)!;
        if (f.relation?.fields.length) return { other, kind: 'one' as const, local: f.relation.fields, remote: f.relation.references };
        // The other side holds the foreign key: find its field pointing back here (same relation name when given)
        const back = [...other.fields.values()].find((g) => g.type === model.name && g.relation?.fields.length && (!f.relation?.name || g.relation.name === f.relation.name));
        if (!back) throw new Error(`memoryPrisma: no foreign key for ${model.name}.${f.name}`);
        return { other, kind: f.list ? ('many' as const) : ('one' as const), local: back.relation!.references, remote: back.relation!.fields };
    }
    const related = (model: Model, row: any, fname: string) => {
        const f = model.fields.get(fname)!;
        const r = relation(model, f);
        const found = rows(r.other.name).filter((o) => r.local.every((l, i) => same(row[l], o[r.remote[i]])));
        return r.kind === 'many' ? found : found[0] ?? null;
    };

    function matchScalar(value: any, cond: any): boolean {
        if (!isObj(cond) || cond instanceof Date) return same(plainValue(value), plainValue(cond));
        return Object.entries(cond).every(([op, arg]: [string, any]) => {
            arg = plainValue(arg);
            switch (op) {
                case 'equals': return same(value, arg);
                case 'in': return (arg as any[]).some((a) => same(value, plainValue(a)));
                case 'notIn': return !(arg as any[]).some((a) => same(value, plainValue(a)));
                case 'not': return !matchScalar(value, arg);
                case 'lt': return value != null && cmp(value, arg) < 0;
                case 'lte': return value != null && cmp(value, arg) <= 0;
                case 'gt': return value != null && cmp(value, arg) > 0;
                case 'gte': return value != null && cmp(value, arg) >= 0;
                case 'contains': return typeof value === 'string' && (cond.mode === 'insensitive' ? value.toLowerCase().includes(String(arg).toLowerCase()) : value.includes(arg));
                case 'startsWith': return typeof value === 'string' && value.startsWith(arg);
                case 'endsWith': return typeof value === 'string' && value.endsWith(arg);
                case 'mode': return true;
                default: throw new Error(`memoryPrisma: where operator ${op} not supported`);
            }
        });
    }
    function matches(model: Model, row: any, where: any): boolean {
        if (!where) return true;
        return Object.entries(where).every(([k, cond]: [string, any]) => {
            if (cond === undefined) return true;
            if (k === 'AND') return (Array.isArray(cond) ? cond : [cond]).every((w) => matches(model, row, w));
            if (k === 'OR') return (cond as any[]).some((w) => matches(model, row, w));
            if (k === 'NOT') return !(Array.isArray(cond) ? cond : [cond]).some((w) => matches(model, row, w));
            const f = model.fields.get(k);
            if (!f) {
                // A compound unique key: tenant_id_company_id_number: { ... }
                if (isObj(cond)) return Object.entries(cond).every(([kk, v]) => same(row[kk], v));
                throw new Error(`memoryPrisma: ${model.name} has no field ${k}`);
            }
            if (f.isModel) {
                const r = relation(model, f);
                const found = rows(r.other.name).filter((o) => r.local.every((l, i) => same(row[l], o[r.remote[i]])));
                if (r.kind === 'many') {
                    if (cond.some) return found.some((o) => matches(r.other, o, cond.some));
                    if (cond.every) return found.every((o) => matches(r.other, o, cond.every));
                    if (cond.none) return !found.some((o) => matches(r.other, o, cond.none));
                    return true;
                }
                if (cond === null) return !found.length;
                const target = isObj(cond) && ('is' in cond || 'isNot' in cond) ? cond : { is: cond };
                if ('isNot' in target) return !found.some((o) => matches(r.other, o, target.isNot));
                return target.is === null ? !found.length : found.some((o) => matches(r.other, o, target.is));
            }
            return matchScalar(row[k], cond);
        });
    }
    function shape(model: Model, row: any, args: { include?: any; select?: any } = {}) {
        if (!row) return row;
        const out: any = args.select ? {} : clone(row);
        const spec = args.select ?? args.include ?? {};
        for (const [k, v] of Object.entries(spec)) {
            if (!v) continue;
            const f = model.fields.get(k);
            if (k === '_count') { out._count = Object.fromEntries(Object.keys((v as any).select ?? {}).map((rel) => [rel, (related(model, row, rel) as any[]).length])); continue; }
            if (!f) throw new Error(`memoryPrisma: unknown field \`${k}\` for ${args.select ? 'select' : 'include'} on model \`${model.name}\``); // as Prisma does
            if (!f.isModel) { out[k] = clone(row[k]); continue; }
            const r = relation(model, f);
            let found = related(model, row, k);
            const sub = isObj(v) ? v : {};
            if (Array.isArray(found)) {
                if (sub.where) found = found.filter((o: any) => matches(r.other, o, sub.where));
                found = sortRows(found, sub.orderBy).slice(sub.skip ?? 0, sub.take != null ? (sub.skip ?? 0) + sub.take : undefined);
                out[k] = found.map((o: any) => shape(r.other, o, sub));
            } else out[k] = found ? shape(r.other, found, sub) : null;
        }
        return out;
    }
    function sortRows(list: any[], orderBy: any) {
        const keys = (Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []).flatMap((o: any) => Object.entries(o)).filter(([, d]) => typeof d === 'string' || isObj(d));
        if (!keys.length) return [...list];
        return [...list].sort((a, b) => {
            for (const [k, d] of keys) {
                const dir = typeof d === 'string' ? d : (d as any).sort;
                const c = cmp(a[k], b[k]);
                if (c) return dir === 'desc' ? -c : c;
            }
            return 0;
        });
    }
    function applyData(model: Model, row: any, data: any) {
        for (const [k, v] of Object.entries(data ?? {})) {
            if (v === undefined) continue;
            const f = model.fields.get(k);
            if (f?.isModel) continue; // nested writes handled by create
            if (isObj(v) && !(v instanceof Date) && f && f.type !== 'Json') {
                const cur = Number(row[k] ?? 0);
                if ('set' in v) row[k] = plainValue(v.set);
                else if ('increment' in v) row[k] = cur + Number(plainValue(v.increment));
                else if ('decrement' in v) row[k] = cur - Number(plainValue(v.decrement));
                else if ('multiply' in v) row[k] = cur * Number(plainValue(v.multiply));
                else if ('divide' in v) row[k] = cur / Number(plainValue(v.divide));
                else row[k] = clone(v);
            } else row[k] = f?.type === 'Decimal' && v !== null ? Number(plainValue(v)) : clone(plainValue(v));
        }
        for (const f of model.fields.values()) if (f.updatedAt) row[f.name] = new Date();
    }
    function checkUnique(model: Model, row: any) {
        for (const key of model.uniques) {
            if (key.some((k) => row[k] === null || row[k] === undefined)) continue;
            const dup = rows(model.name).find((o) => o !== row && key.every((k) => same(o[k], row[k])));
            if (dup) throw Object.assign(new Error(`Unique constraint failed on ${model.name}(${key.join(', ')})`), { code: 'P2002' });
        }
    }
    function insert(model: Model, data: any) {
        const row: any = {};
        for (const f of model.fields.values()) {
            if (f.isModel) continue;
            row[f.name] = f.default ? f.default() : f.updatedAt ? new Date() : null;
        }
        applyData(model, row, data);
        // belongsTo connect: { account: { connect: { id } } }
        for (const [k, v] of Object.entries(data ?? {})) {
            const f = model.fields.get(k);
            if (f?.isModel && isObj(v) && v.connect && f.relation?.fields.length) f.relation.fields.forEach((lf, i) => { row[lf] = v.connect[f.relation!.references[i]]; });
        }
        checkUnique(model, row);
        rows(model.name).push(row);
        // hasMany nested create: { lines: { create: [...] } }
        for (const [k, v] of Object.entries(data ?? {})) {
            const f = model.fields.get(k);
            if (!f?.isModel || !isObj(v)) continue;
            const r = relation(model, f);
            const items = v.create ? (Array.isArray(v.create) ? v.create : [v.create]) : v.createMany ? v.createMany.data : [];
            if (r.kind === 'many' || !f.relation?.fields.length) for (const it of items) insert(r.other, { ...it, ...Object.fromEntries(r.remote.map((rf, i) => [rf, row[r.local[i]]])) });
        }
        return row;
    }
    function find(model: Model, where: any) { return rows(model.name).filter((r) => matches(model, r, where)); }
    /** Removes rows and, as the database would, the rows whose relation to them says onDelete: Cascade */
    function remove(model: Model, list: any[]) {
        if (!list.length) return;
        tables.set(model.name, rows(model.name).filter((r) => !list.includes(r)));
        for (const other of models.values()) {
            for (const f of other.fields.values()) {
                if (f.type !== model.name || !f.relation?.cascade) continue;
                const children = rows(other.name).filter((c) => list.some((p) => f.relation!.fields.every((lf, i) => same(c[lf], p[f.relation!.references[i]]))));
                remove(other, children);
            }
        }
    }
    const agg = (list: any[], spec: any) => {
        const out: any = {};
        for (const op of ['_sum', '_avg', '_min', '_max'] as const) {
            if (!spec[op]) continue;
            out[op] = {};
            for (const k of Object.keys(spec[op])) {
                const vals = list.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
                out[op][k] = !vals.length ? null
                    : op === '_sum' ? vals.reduce((t, v) => t + Number(v), 0)
                        : op === '_avg' ? vals.reduce((t, v) => t + Number(v), 0) / vals.length
                            : vals.reduce((m, v) => (cmp(v, m) * (op === '_min' ? -1 : 1) > 0 ? v : m));
            }
        }
        if (spec._count) out._count = spec._count === true ? list.length : Object.fromEntries(Object.keys(spec._count).map((k) => [k, k === '_all' ? list.length : list.filter((r) => r[k] != null).length]));
        return out;
    };
    function delegate(model: Model) {
        const one = async (a: any = {}) => shape(model, sortRows(find(model, a.where), a.orderBy)[a.skip ?? 0] ?? null, a);
        const orThrow = (fn: (a: any) => Promise<any>) => async (a: any) => { const r = await fn(a); if (!r) throw Object.assign(new Error(`No ${model.name} found`), { code: 'P2025' }); return r; };
        const updateRow = (row: any, data: any) => {
            const backup = { ...row };
            applyData(model, row, data);
            try { checkUnique(model, row); } catch (e) { Object.assign(row, backup); throw e; }
            return row;
        };
        return {
            findMany: async (a: any = {}) => { const list = sortRows(find(model, a.where), a.orderBy); return list.slice(a.skip ?? 0, a.take != null ? (a.skip ?? 0) + a.take : undefined).map((r) => shape(model, r, a)); },
            findFirst: one,
            findFirstOrThrow: orThrow(one),
            findUnique: one,
            findUniqueOrThrow: orThrow(one),
            count: async (a: any = {}) => find(model, a.where).length,
            create: async (a: any) => shape(model, insert(model, a.data), a),
            createMany: async (a: any) => {
                let count = 0;
                // skipDuplicates: a row whose id or unique key is taken is left out, as MySQL's INSERT IGNORE does
                for (const d of Array.isArray(a.data) ? a.data : [a.data]) { try { insert(model, d); count++; } catch (e: any) { if (!a.skipDuplicates || e?.code !== 'P2002') throw e; } }
                return { count };
            },
            update: async (a: any) => {
                const row = find(model, a.where)[0];
                if (!row) throw Object.assign(new Error(`No ${model.name} to update`), { code: 'P2025' });
                return shape(model, updateRow(row, a.data), a);
            },
            updateMany: async (a: any) => { const list = find(model, a.where); list.forEach((r) => updateRow(r, a.data)); return { count: list.length }; },
            upsert: async (a: any) => {
                const row = find(model, a.where)[0];
                return shape(model, row ? updateRow(row, a.update) : insert(model, a.create), a);
            },
            delete: async (a: any) => {
                const row = find(model, a.where)[0];
                if (!row) throw Object.assign(new Error(`No ${model.name} to delete`), { code: 'P2025' });
                remove(model, [row]);
                return clone(row);
            },
            deleteMany: async (a: any = {}) => { const list = find(model, a.where); remove(model, list); return { count: list.length }; },
            aggregate: async (a: any) => agg(find(model, a.where), a),
            groupBy: async (a: any) => {
                const by: string[] = Array.isArray(a.by) ? a.by : [a.by];
                const groups = new Map<string, any[]>();
                for (const r of find(model, a.where)) {
                    const key = JSON.stringify(by.map((k) => r[k]));
                    groups.set(key, [...(groups.get(key) ?? []), r]);
                }
                return [...groups.values()].map((list) => ({ ...Object.fromEntries(by.map((k) => [k, list[0][k]])), ...agg(list, a) }));
            },
        };
    }
    const client: any = {
        $transaction: async (arg: any) => (typeof arg === 'function' ? arg(client) : Promise.all(arg)),
        $queryRaw: async () => [],
        $executeRaw: async () => 0,
        $connect: async () => undefined,
        $disconnect: async () => undefined,
        /** Test access: the rows of a model by its accessor name (e.g. db._rows('journalLine')) */
        _rows: (accessor: string) => rows(byAccessor.get(accessor)!.name),
        _reset: () => { for (const k of tables.keys()) tables.set(k, []); },
    };
    for (const [accessor, model] of byAccessor) client[accessor] = delegate(model);
    return client;
}
