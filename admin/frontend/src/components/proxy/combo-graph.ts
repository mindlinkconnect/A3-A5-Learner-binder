import type { Edge, Node } from '@xyflow/react';
// The combo tree (what the backend stores, see backend/src/modules/proxy/combo.ts) and its flat board form.
export type Ref = { connection_id: string; model: string };
type Pos = { pos?: { x: number; y: number } };
/** How hard a reasoning model thinks; unset keeps the model's default. */
export type Think = 'off' | 'low' | 'medium' | 'high';
/** timeout: seconds each model call gets before the next backup takes over (backend default 60). handoff: default answers alone, all sub-agents at once only for big tasks; 'pick': its model picks whom to ask; 'race': first answer that passes a check wins. */
export type AgentNode = Ref & Pos & { kind: 'agent'; name: string; instructions: string; fallback: Ref[]; children: ComboNode[]; think?: Think; timeout?: number; handoff?: 'pick' | 'race'; skills?: string[] };
export type LinkNode = Pos & { kind: 'combo'; name: string; combo_id: string };
export type ComboNode = AgentNode | LinkNode;
export type AgentData = Omit<AgentNode, 'children' | 'pos'>;
export type NodeData = AgentData | Omit<LinkNode, 'pos'>;
export type FlowNode = Node<NodeData>;
export type Connection = { id: string; provider: string; name: string; is_active: boolean; models: string[]; disabled_models: string[] };
export type ComboLite = { id: string; name: string; is_active: boolean };
/** A downloaded skill (Skills page); agents list the ids of the ones they use. */
export type SkillLite = { id: string; name: string; description: string };
export type Combo = ComboLite & { slug: string; description: string | null; root: AgentNode; problems: string[]; is_chat: boolean; updated_at: string };
export const COMBO = 'id slug name description is_active root problems is_chat updated_at';
export const LOAD = `query { aiCombos { ${COMBO} } aiProviderConnections { id provider name is_active models disabled_models } aiSkills { id name description } }`;
// Same limits as the backend, which enforces them.
export const MAX_DEPTH = 3;
export const MAX_CHILDREN = 8;
export const MAX_FALLBACK = 3;
export const MAX_SKILLS = 10;
export const ROOT = 'lead';
export const NODE_W = 240;
const GAP_X = 40;
const LEVEL_H = 190;
let seq = 0;
export const newId = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;
export const makeEdge = (source: string, target: string): Edge => ({ id: `${source}->${target}`, source, target });
export const enabledModels = (c: Connection) => c.models.filter((m) => !c.disabled_models.includes(m));
const parentOf = (id: string, edges: Edge[]) => edges.find((e) => e.target === id)?.source;
/** Sub-agents of a node, left to right as they sit on the board. */
export function childIds(id: string, nodes: FlowNode[], edges: Edge[]): string[] {
    const x = new Map(nodes.map((n) => [n.id, n.position.x]));
    return edges.filter((e) => e.source === id && x.has(e.target)).map((e) => e.target).sort((a, b) => x.get(a)! - x.get(b)!);
}
/** Lays the lead's tree out top-down; nodes not connected to the lead stay where they are. */
export function layout(nodes: FlowNode[], edges: Edge[]): FlowNode[] {
    const pos = new Map<string, { x: number; y: number }>();
    let slot = 0;
    const place = (id: string, depth: number): number => {
        const kids = childIds(id, nodes, edges);
        const x = kids.length ? kids.map((k) => place(k, depth + 1)).reduce((a, b) => a + b) / kids.length : slot++ * (NODE_W + GAP_X);
        pos.set(id, { x, y: depth * LEVEL_H });
        return x;
    };
    place(ROOT, 0);
    return nodes.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n));
}
export function treeToFlow(root: AgentNode): { nodes: FlowNode[]; edges: Edge[] } {
    const nodes: FlowNode[] = [];
    const edges: Edge[] = [];
    const walk = (n: ComboNode, parent: string | null) => {
        const id = parent === null ? ROOT : newId();
        const { children = [], pos, ...data } = n as AgentNode;
        nodes.push({ id, type: n.kind, position: pos ?? { x: 0, y: 0 }, data: data as NodeData, deletable: parent !== null });
        if (parent) edges.push(makeEdge(parent, id));
        children.forEach((c) => walk(c, id));
    };
    walk(root, null);
    // Combos saved before positions were stored get laid out.
    const placed = (n: ComboNode): boolean => !!n.pos && (n.kind === 'combo' || n.children.every(placed));
    return { nodes: placed(root) ? nodes : layout(nodes, edges), edges };
}
/** loose: names of nodes on the board that aren't connected to the lead. */
export function flowToTree(nodes: FlowNode[], edges: Edge[]): { root: AgentNode; loose: string[] } {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const seen = new Set<string>();
    const build = (id: string): ComboNode => {
        seen.add(id);
        const { data: d, position } = byId.get(id)!;
        const pos = { x: Math.round(position.x), y: Math.round(position.y) };
        return d.kind === 'combo' ? { ...d, pos } : { ...d, children: childIds(id, nodes, edges).map(build), pos };
    };
    const root = build(ROOT) as AgentNode;
    return { root, loose: nodes.filter((n) => !seen.has(n.id)).map((n) => n.data.name || 'Unnamed') };
}
function depthOf(id: string, edges: Edge[]): number {
    let d = 0;
    for (let p = parentOf(id, edges); p && d < 50; p = parentOf(p, edges)) d++;
    return d;
}
function height(id: string, edges: Edge[]): number {
    const kids = edges.filter((e) => e.source === id);
    return kids.length ? 1 + Math.max(...kids.map((e) => height(e.target, edges))) : 0;
}
/** Why source can't take target as a sub-agent, or null. Connecting re-parents target. */
export function connectProblem(nodes: FlowNode[], edges: Edge[], source: string, target: string): string | null {
    if (source === target) return 'A node can’t connect to itself';
    if (target === ROOT) return 'The lead is the top of the combo, it can’t be a sub-agent';
    if (nodes.find((n) => n.id === source)?.data.kind !== 'agent') return 'A linked combo can’t have sub-agents';
    for (let p: string | undefined = source; p; p = parentOf(p, edges)) if (p === target) return 'That would make a loop';
    const rest = edges.filter((e) => e.target !== target);
    if (rest.filter((e) => e.source === source).length >= MAX_CHILDREN) return `An agent can have at most ${MAX_CHILDREN} sub-agents`;
    if (depthOf(source, rest) + 1 + height(target, rest) > MAX_DEPTH) return `Sub-agents go at most ${MAX_DEPTH} levels below the lead`;
    return null;
}
export const connect = (edges: Edge[], source: string, target: string) => [...edges.filter((e) => e.target !== target), makeEdge(source, target)];
export function refProblem(r: Ref, conns: Connection[]): string | null {
    const c = conns.find((x) => x.id === r.connection_id);
    if (!c) return 'no connection picked';
    if (!c.is_active) return `connection "${c.name}" is switched off`;
    if (!enabledModels(c).includes(r.model)) return `${r.model || 'no model'} is not enabled on "${c.name}"`;
    return null;
}
/** Live version of the backend's comboProblems for one node (linked combos aren't walked into). */
export function nodeProblems(d: NodeData, conns: Connection[], combos: ComboLite[], selfId: string | null): string[] {
    const out = d.name.trim() ? [] : ['needs a name'];
    if (d.kind === 'combo') {
        const c = combos.find((x) => x.id === d.combo_id);
        if (!c) return [...out, 'linked combo not found'];
        if (c.id === selfId) return [...out, 'links to itself'];
        return c.is_active ? out : [...out, `combo "${c.name}" is switched off`];
    }
    if (d.timeout !== undefined && !(Number.isInteger(d.timeout) && d.timeout >= 10 && d.timeout <= 600)) out.push('time limit must be a whole number from 10 to 600 seconds');
    return [d, ...d.fallback].reduce((acc, r, i) => {
        const p = refProblem(r, conns);
        return p ? [...acc, `${i ? `backup ${i}` : 'model'}: ${p}`] : acc;
    }, out);
}
/** edge: happens on the line from the node's parent (a hand-off or a report back), like the backend's via_parent. */
/** ms: how long that model call or sub-agent took (test runs only). */
/** skip: a race stopped it because another answer won. */
export type Step = { node: string; edge?: string; status: 'run' | 'ok' | 'fail' | 'skip'; text: string; ms?: number };
/**
 * Dry run: walks the board the way a request would go. Each agent tries its model, then its backups in order,
 * then hands work to all its sub-agents at once, like the runtime does (at run time the lead picks which ones it needs).
 */
export function simulate(nodes: FlowNode[], edges: Edge[], refDown: (r: Ref) => string | null, linkDown: (d: LinkNode) => string | null): Step[] {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const steps: Step[] = [];
    /** The node's own work, after it was handed its task. */
    const work = (id: string): boolean => {
        const d = byId.get(id)!.data;
        if (d.kind === 'combo') {
            const why = linkDown(d);
            steps.push({ node: id, status: why ? 'fail' : 'ok', text: why ? `${d.name} can’t run: ${why}` : `${d.name} runs its own combo` });
            return !why;
        }
        const refs = [d, ...d.fallback];
        const at = refs.findIndex((r) => !refDown(r));
        refs.slice(0, at < 0 ? refs.length : at).forEach((r, i) =>
            steps.push({ node: id, status: 'fail', text: `${d.name}: ${i ? `backup ${i} (${r.model})` : r.model || 'its model'} fails, ${refDown(r)}` }));
        const kids = childIds(id, nodes, edges);
        if (at < 0) {
            steps.push({ node: id, status: 'fail', text: kids.length ? `${d.name} has no working model left, so its task goes straight to its sub-agents` : `${d.name} has no working model left` });
            if (!kids.length) return false;
        } else {
            steps.push({ node: id, status: 'ok', text: at ? `${d.name} falls back to backup ${at} (${refs[at].model})` : `${d.name} works with ${refs[at].model}` });
        }
        kids.forEach((k) => steps.push({ node: k, edge: `${id}->${k}`, status: 'run', text: `${d.name} hands a task to ${byId.get(k)!.data.name}` }));
        const oks = kids.map((k) => {
            const ok = work(k);
            const kid = byId.get(k)!.data.name;
            steps.push({ node: k, edge: `${id}->${k}`, status: ok ? 'ok' : 'fail', text: ok ? `${kid} reports back to ${d.name}` : `${d.name} carries on without ${kid}` });
            return ok;
        });
        // With no model of its own, the agent only succeeds through a sub-agent.
        return at >= 0 || oks.some(Boolean);
    };
    const lead = byId.get(ROOT)!.data.name;
    steps.push({ node: ROOT, status: 'run', text: `A request reaches the lead, ${lead}` });
    const ok = work(ROOT);
    steps.push({ node: ROOT, status: ok ? 'ok' : 'fail', text: ok ? `${lead} combines the results and replies` : 'The request fails: the lead has no working model' });
    return steps;
}
