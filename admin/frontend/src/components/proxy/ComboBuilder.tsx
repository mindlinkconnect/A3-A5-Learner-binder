import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
    Background, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
    type Connection as FlowConnection, type Edge, type EdgeChange, type FinalConnectionState, type NodeChange, type NodeProps, type XYPosition,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
    AlertTriangle, ArrowLeft, Bot, Check, Crown, ExternalLink, FileText, GripVertical, Image as ImageIcon, LayoutGrid, Link2, Loader2, Pause, Play, Plus, RotateCcw, Send, SkipForward, Sparkles, Square, Trash2, Unplug, X,
} from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { Switch } from '@headlessui/react';
import { switchCls, switchThumbCls } from '@tracker/ui/lib/ui.ts';
import { gql, iconBtn, inputCls, labelCls, primaryBtn, secondaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
import {
    COMBO, LOAD, MAX_CHILDREN, childIds, MAX_FALLBACK, MAX_SKILLS, NODE_W, ROOT, connect, connectProblem, enabledModels, flowToTree, layout, newId, nodeProblems, refProblem,
    simulate, treeToFlow, type Combo, type Connection, type FlowNode, type LinkNode, type NodeData, type Ref, type SkillLite, type Step, type Think,
} from './combo-graph';
import { ACCEPT, readRunFile, type RunFile } from './combo-files';
type Palette = { kind: 'agent' } | { kind: 'combo'; combo_id: string; name: string };
type Status = Step['status'];
/** Right-click menu: x/y are relative to the board, at is the flow position (for adding on empty space). */
type Menu = { x: number; y: number } & ({ kind: 'node'; id: string } | { kind: 'edge'; id: string } | { kind: 'pane'; at: XYPosition });
const DND = 'application/x-combo-node';
const refKey = (r: Ref) => `${r.connection_id}|${r.model}`;
const firstRef = (conns: Connection[]): Ref => {
    const c = conns.find((x) => x.is_active && enabledModels(x).length > 0);
    return { connection_id: c?.id ?? '', model: c ? enabledModels(c)[0] : '' };
};
const Board = createContext<{
    conns: Connection[]; combos: Combo[]; skills: SkillLite[]; selfId: string | null; loose: Set<string>; status: Record<string, Status>; live: Set<string>;
    addChild: (id: string) => void;
}>({ conns: [], combos: [], skills: [], selfId: null, loose: new Set(), status: {}, live: new Set(), addChild: () => {} });
function RefPicker({ value, conns, onChange }: { value: Ref; conns: Connection[]; onChange: (r: Ref) => void }) {
    const usable = conns.filter((c) => c.is_active && enabledModels(c).length > 0);
    const conn = conns.find((c) => c.id === value.connection_id);
    const models = conn ? enabledModels(conn) : [];
    return (
        <div className="grid grid-cols-1 gap-1.5">
            <select value={value.connection_id} aria-label="Connection" className={inputCls}
                onChange={(e) => onChange({ connection_id: e.target.value, model: enabledModels(conns.find((c) => c.id === e.target.value)!)[0] ?? '' })}>
                {!usable.some((c) => c.id === value.connection_id) && <option value={value.connection_id}>{conn ? `${conn.name} (off)` : 'Pick a connection'}</option>}
                {usable.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.provider}</option>)}
            </select>
            <select value={value.model} aria-label="Model" className={cn(inputCls, 'font-mono text-xs')} onChange={(e) => onChange({ ...value, model: e.target.value })}>
                {!models.includes(value.model) && <option value={value.model}>{value.model ? `${value.model} (not enabled)` : 'Pick a model'}</option>}
                {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
        </div>
    );
}
function NodeCard({ id, data, selected }: NodeProps<FlowNode>) {
    const { conns, combos, skills, selfId, loose, status, live, addChild } = useContext(Board);
    const problems = nodeProblems(data, conns, combos, selfId);
    const isLead = id === ROOT;
    const st = status[id];
    const Icon = isLead ? Crown : data.kind === 'combo' ? Link2 : Bot;
    const handle = '!w-3 !h-3 !border-2 !border-background !bg-primary';
    return (
        <div style={{ width: NODE_W }} className={cn(
            'relative rounded-xl border-2 bg-card text-foreground shadow-sm transition-[border-color,box-shadow]',
            data.kind === 'combo' ? 'border-dashed' : '',
            st === 'ok' ? 'border-success' : st === 'fail' ? 'border-destructive' : isLead ? 'border-primary' : 'border-border',
            loose.has(id) && 'opacity-60',
            selected && 'ring-2 ring-ring/60 ring-offset-2 ring-offset-background',
            live.has(id) && 'shadow-[0_0_0_6px_rgba(56,189,248,0.35)]',
        )}>
            {!isLead && <Handle type="target" position={Position.Top} className={handle} />}
            <div className="flex items-center gap-2 px-3 pt-2.5">
                <Icon className={cn('w-4 h-4 shrink-0', isLead ? 'text-warning' : 'text-primary')} />
                <span className="text-sm font-medium truncate flex-1">{data.name || 'Unnamed'}</span>
                <span className="text-[10px] text-muted-foreground">{isLead ? 'Lead' : data.kind === 'combo' ? 'Combo' : 'Agent'}</span>
            </div>
            <div className="px-3 pb-2.5 pt-1 space-y-1 text-[11px] text-muted-foreground">
                {data.kind === 'agent' ? (
                    <>
                        <div className="truncate">{conns.find((c) => c.id === data.connection_id)?.name ?? 'No connection'} · <span className="font-mono">{data.model || '—'}</span></div>
                        {data.fallback.length > 0 && <div className="truncate">+{data.fallback.length} backup{data.fallback.length > 1 ? 's' : ''}: <span className="font-mono">{data.fallback.map((f) => f.model).join(', ')}</span></div>}
                        {(data.think || data.timeout || data.handoff) && (
                            <div className="truncate">{[data.handoff === 'pick' && 'model picks sub-agents', data.handoff === 'race' && 'races sub-agents', data.think && `thinking: ${data.think}`, data.timeout && `${data.timeout}s limit`].filter(Boolean).join(' · ')}</div>
                        )}
                        {data.skills?.length ? (
                            <div className="flex items-center gap-1 truncate text-primary">
                                <Sparkles className="w-3 h-3 shrink-0" /><span className="truncate">{data.skills.map((id) => skills.find((k) => k.id === id)?.name ?? 'missing skill').join(', ')}</span>
                            </div>
                        ) : null}
                    </>
                ) : (
                    <div className="truncate">Runs combo/{combos.find((c) => c.id === data.combo_id)?.slug ?? '?'}</div>
                )}
                {loose.has(id) && <div className="text-info">Not connected: drag a line to it from an agent</div>}
                {problems.length > 0 && (
                    <div className="flex items-center gap-1 text-warning" title={problems.join('\n')}>
                        <AlertTriangle className="w-3 h-3 shrink-0" /><span className="truncate">{problems[0]}</span>{problems.length > 1 && <span>+{problems.length - 1}</span>}
                    </div>
                )}
            </div>
            {data.kind === 'agent' && (
                <>
                    <Handle type="source" position={Position.Bottom} className={handle} />
                    <button type="button" onClick={(e) => { e.stopPropagation(); addChild(id); }} aria-label={`Add a sub-agent under ${data.name || 'this agent'}`}
                        className="nodrag absolute -bottom-3 right-3 flex items-center gap-0.5 rounded-full border border-border bg-card px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:border-primary">
                        <Plus className="w-3 h-3" /> Sub-agent
                    </button>
                </>
            )}
        </div>
    );
}
const nodeTypes = { agent: NodeCard, combo: NodeCard };
export function ComboBuilder({ comboId }: { comboId: string }) {
    return <ReactFlowProvider><Builder comboId={comboId} /></ReactFlowProvider>;
}
function Builder({ comboId }: { comboId: string }) {
    const rf = useReactFlow<FlowNode>();
    const [conns, setConns] = useState<Connection[]>([]);
    const [combos, setCombos] = useState<Combo[]>([]);
    const [skills, setSkills] = useState<SkillLite[]>([]);
    const [meta, setMeta] = useState({ id: null as string | null, slug: '', name: '', description: '' });
    const [isChat, setIsChat] = useState(false);
    const [serverProblems, setServerProblems] = useState<string[]>([]);
    const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [selected, setSelected] = useState<string | null>(null);
    const [tab, setTab] = useState<'details' | 'simulate'>('details');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [menu, setMenu] = useState<Menu | null>(null);
    // Auto-save: every edit bumps rev; a save stores the rev it sent. failedRev stops retrying a refused save until the next edit.
    const [rev, setRev] = useState(0);
    const [savedRev, setSavedRev] = useState(0);
    const [failedRev, setFailedRev] = useState(-1);
    const [saving, setSaving] = useState(false);
    const dirty = rev !== savedRev;
    const [down, setDown] = useState<Set<string>>(new Set());
    const [steps, setSteps] = useState<Step[] | null>(null);
    const [at, setAt] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [mode, setMode] = useState<'test' | 'dry'>('test');
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<RunFile[]>([]);
    const [reading, setReading] = useState(0);
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<{ reply: string; ms: number } | null>(null);
    // The conversation test runs continue while the saved combo's memory is on (Memory page); a new one forgets nothing, it just starts fresh.
    const [session, setSession] = useState(() => crypto.randomUUID());
    const [elapsed, setElapsed] = useState(0);
    const runRef = useRef<string | null>(null); // the backend id of the test run in progress
    const logEnd = useRef<HTMLLIElement>(null);
    useEffect(() => {
        gql(LOAD)
            .then((d) => {
                setConns(d.aiProviderConnections);
                setCombos(d.aiCombos);
                setSkills(d.aiSkills);
                let root;
                if (comboId === 'new') {
                    root = { kind: 'agent' as const, name: 'Lead', ...firstRef(d.aiProviderConnections), instructions: '', fallback: [], children: [] };
                } else {
                    const c: Combo | undefined = d.aiCombos.find((x: Combo) => x.id === comboId);
                    if (!c) throw new Error('Combo not found');
                    setMeta({ id: c.id, slug: c.slug, name: c.name, description: c.description ?? '' });
                    setIsChat(c.is_chat);
                    setServerProblems(c.problems);
                    root = c.root;
                }
                const f = treeToFlow(root);
                setNodes(f.nodes);
                setEdges(f.edges);
            })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, [comboId]);
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    useEffect(() => {
        if (!notice) return;
        const t = setTimeout(() => setNotice(null), 3500);
        return () => clearTimeout(t);
    }, [notice]);
    useEffect(() => {
        if (!playing || !steps) return;
        if (at >= steps.length - 1) { setPlaying(false); return; }
        // Hand-offs made together play almost together, so parallel sub-agents light up at once.
        const handoff = (s?: Step) => !!s?.edge && s.status === 'run';
        const t = setTimeout(() => setAt((a) => a + 1), handoff(steps[at]) && handoff(steps[at + 1]) ? 150 : 900);
        return () => clearTimeout(t);
    }, [playing, at, steps]);
    // Any edit schedules a save and makes a finished dry run stale.
    const changed = (layoutOnly = false) => {
        setRev((r) => r + 1);
        if (!layoutOnly) { setSteps(null); setPlaying(false); }
    };
    const loose = useMemo(() => new Set(nodes.filter((n) => n.id !== ROOT && !edges.some((e) => e.target === n.id)).map((n) => n.id)), [nodes, edges]);
    // live: nodes handed a task that haven't reported back yet, so sub-agents running in parallel light up together.
    const { status, live, liveEdges } = useMemo(() => {
        const status: Record<string, Status> = {};
        const live = new Set<string>();
        const liveEdges = new Set<string>();
        const shown = steps?.slice(0, at + 1) ?? [];
        shown.forEach((s) => {
            status[s.node] = s.status;
            if (!s.edge) return;
            if (s.status === 'run') { live.add(s.node); liveEdges.add(s.edge); } else { live.delete(s.node); liveEdges.delete(s.edge); }
        });
        if ((steps && at < steps.length - 1) || running) live.add(ROOT);
        return { status, live, liveEdges };
    }, [steps, at, running]);
    const current = steps?.[at];
    const shownEdges = useMemo(() => edges.map((e) => {
        if (liveEdges.has(e.id) || current?.edge === e.id) return { ...e, animated: true, style: { stroke: '#38bdf8', strokeWidth: 3 } };
        const st = status[e.target];
        return st === 'ok' ? { ...e, style: { stroke: '#10b981', strokeWidth: 2 } } : st === 'fail' ? { ...e, style: { stroke: '#ef4444', strokeWidth: 2, strokeDasharray: '6 4' } } : e;
    }), [edges, current, status, liveEdges]);
    const handleNodesChange = (cs: NodeChange<FlowNode>[]) => {
        onNodesChange(cs);
        if (cs.some((c) => c.type === 'remove')) changed();
        else if (cs.some((c) => c.type === 'position' && c.dragging === false)) changed(true); // a drag ended: save the layout
    };
    const handleEdgesChange = (cs: EdgeChange<Edge>[]) => { onEdgesChange(cs); if (cs.some((c) => c.type === 'remove')) changed(); };
    const onConnect = (c: FlowConnection) => {
        const why = connectProblem(nodes, edges, c.source, c.target);
        if (why) return setNotice(why);
        setEdges((es) => connect(es, c.source, c.target));
        changed();
    };
    const updateData = (id: string, patch: Partial<NodeData>) => {
        setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } as NodeData } : n)));
        changed();
    };
    const uniqueName = (base: string) => {
        const used = new Set(nodes.map((n) => n.data.name.toLowerCase()));
        let i = 1;
        while (used.has(`${base} ${i}`.toLowerCase())) i++;
        return `${base} ${i}`;
    };
    /** at: where it was dropped (stays loose unless dropped on an agent); parent: attach under it and tidy the tree. */
    const addNode = (item: Palette, at?: XYPosition, parent?: string) => {
        const id = newId();
        const data: NodeData = item.kind === 'agent'
            ? { kind: 'agent', name: uniqueName('Agent'), ...firstRef(conns), instructions: '', fallback: [] }
            : { kind: 'combo', name: item.name, combo_id: item.combo_id };
        const next = [...nodes, { id, type: data.kind, position: at ?? { x: 0, y: 0 }, data }];
        const why = parent ? connectProblem(next, edges, parent, id) : null;
        if (why) setNotice(why);
        const nextEdges = parent && !why ? connect(edges, parent, id) : edges;
        setNodes(parent && !why ? layout(next, nextEdges) : next);
        setEdges(nextEdges);
        setSelected(id);
        setTab('details');
        changed();
    };
    const descendants = (id: string): string[] => edges.filter((e) => e.source === id).flatMap((e) => [e.target, ...descendants(e.target)]);
    /** Deletes nodes; with lift, a deleted node's sub-agents move up to its parent instead of being left loose. */
    const removeNodes = (ids: string[], lift = true) => {
        const gone = new Set(ids.filter((id) => id !== ROOT));
        if (!gone.size) return;
        let es = edges;
        if (lift) gone.forEach((id) => {
            const parent = es.find((e) => e.target === id)?.source;
            if (parent) es.filter((e) => e.source === id).forEach((e) => { es = connect(es, parent, e.target); });
        });
        es = es.filter((e) => !gone.has(e.source) && !gone.has(e.target));
        setNodes((ns) => ns.filter((n) => !gone.has(n.id)));
        setEdges(es);
        setSelected(null);
        changed();
    };
    const removeEdges = (ids: string[]) => {
        if (!ids.length) return;
        setEdges((es) => es.filter((e) => !ids.includes(e.id)));
        changed();
    };
    // Delete/Backspace outside form fields removes what's selected on the board.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMenu(null);
            if (e.key !== 'Delete' && e.key !== 'Backspace') return;
            const t = e.target as HTMLElement;
            if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
            removeNodes(nodes.filter((n) => n.selected).map((n) => n.id));
            removeEdges(edges.filter((ed) => ed.selected).map((ed) => ed.id));
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });
    /** A line dragged from an agent and let go on empty space makes a new sub-agent there; on a node, it connects to it. */
    const onConnectEnd = (e: MouseEvent | TouchEvent, s: FinalConnectionState) => {
        if (s.isValid || !s.fromNode || s.fromHandle?.type !== 'source') return;
        const { clientX, clientY } = 'changedTouches' in e ? e.changedTouches[0] : e;
        const p = rf.screenToFlowPosition({ x: clientX, y: clientY });
        const hit = rf.getIntersectingNodes({ x: p.x, y: p.y, width: 1, height: 1 })[0];
        if (hit) return hit.id !== s.fromNode.id && onConnect({ source: s.fromNode.id, target: hit.id, sourceHandle: null, targetHandle: null });
        addNode({ kind: 'agent' }, { x: p.x - NODE_W / 2, y: p.y }, s.fromNode.id);
    };
    const boardRef = useRef<HTMLDivElement>(null);
    const menuAt = (e: { clientX: number; clientY: number }) => {
        const r = boardRef.current!.getBoundingClientRect();
        return { x: Math.min(e.clientX - r.left, r.width - 210), y: Math.min(e.clientY - r.top, r.height - 200) };
    };
    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        const raw = e.dataTransfer.getData(DND);
        if (!raw) return;
        const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        const over = rf.getIntersectingNodes({ x: p.x, y: p.y, width: 1, height: 1 }).find((n) => n.data.kind === 'agent');
        addNode(JSON.parse(raw), { x: p.x - NODE_W / 2, y: p.y - 30 }, over?.id);
    };
    const tidy = () => {
        setNodes((ns) => layout(ns, edges));
        changed(true);
        setTimeout(() => rf.fitView({ padding: 0.3, maxZoom: 1, duration: 300 }), 0);
    };
    /** Why the board can't be saved yet (the backend refuses these too), or null. */
    const blocker = useMemo(() => {
        if (!meta.name.trim()) return 'give the combo a name';
        if (!/^[a-z0-9][a-z0-9-]*$/.test(meta.slug)) return 'give the combo a slug (lowercase letters, digits and dashes)';
        const stray = flowToTree(nodes, edges).loose;
        if (stray.length) return `not connected to the lead: ${stray.join(', ')}`;
        for (const n of nodes) {
            const p = nodeProblems(n.data, conns, combos, meta.id)[0];
            if (p) return `"${n.data.name || 'Unnamed'}": ${p}`;
        }
        return null;
    }, [meta, nodes, edges, conns, combos]);
    const save = async (r: number) => {
        setSaving(true);
        try {
            const c: Combo = (await gql(`mutation($id:ID,$s:String!,$n:String!,$d:String,$r:JSON!){ saveAiCombo(id:$id, slug:$s, name:$n, description:$d, root:$r){ ${COMBO} } }`,
                { id: meta.id, s: meta.slug, n: meta.name, d: meta.description || null, r: flowToTree(nodes, edges).root })).saveAiCombo;
            setMeta((m) => ({ ...m, id: c.id }));
            setServerProblems(c.problems);
            setCombos((cs) => (cs.some((x) => x.id === c.id) ? cs.map((x) => (x.id === c.id ? c : x)) : [...cs, c]));
            setSavedRev(r);
            setError(null);
            if (!meta.id) history.replaceState(null, '', `/proxy/combo/${c.id}`);
        } catch (e: any) {
            setFailedRev(r);
            setError(e.message);
        } finally {
            setSaving(false);
        }
    };
    useEffect(() => {
        if (!dirty || saving || blocker || rev === failedRev) return;
        const t = setTimeout(() => save(rev), 800);
        return () => clearTimeout(t);
    }, [rev, saving, blocker, failedRev]);
    const remove = async () => {
        if (!meta.id || !confirm(`Delete combo "${meta.name}"?`)) return;
        setBusy(true); setError(null);
        try {
            await gql(`mutation($id:ID!){ deleteAiCombo(id:$id) }`, { id: meta.id });
            setSavedRev(rev);
            window.location.href = '/proxy/combo';
        } catch (e: any) {
            setError(e.message);
            setBusy(false);
        }
    };
    // Only one combo answers the in-app AI Assistant: switching it on here moves it off the other one.
    const toggleChat = async () => {
        setBusy(true); setError(null);
        try {
            await gql(`mutation($id:ID){ setAiChatCombo(id:$id) }`, { id: isChat ? null : meta.id });
            setIsChat(!isChat);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    };
    const addFiles = async (list: FileList) => {
        const picked = [...list];
        setReading((n) => n + picked.length);
        for (const f of picked) {
            try {
                const read = await readRunFile(f);
                setFiles((fs) => [...fs, read]);
            } catch (e: any) {
                setError(e.message);
            } finally {
                setReading((n) => n - 1);
            }
        }
    };
    /** The backend names nodes by child indexes from the lead; the board orders children left to right, as flowToTree sent them. */
    const nodeAt = (path: number[]) => {
        let id = ROOT;
        for (const i of path) {
            const next = nodes.find((n) => n.id === id)?.data.kind === 'agent' ? childIds(id, nodes, edges)[i] : undefined;
            if (!next) break; // inside a linked combo: stay on its node
            id = next;
        }
        return id;
    };
    const toStep = (s: { path: number[]; via_parent: boolean; status: Status; text: string; ms?: number | null }): Step => {
        const node = nodeAt(s.path);
        const parent = s.path.length ? nodeAt(s.path.slice(0, -1)) : null;
        return { node, status: s.status, text: s.text, ms: s.ms ?? undefined, edge: s.via_parent && parent && parent !== node ? `${parent}->${node}` : undefined };
    };
    /** Starts a run on the backend, then polls it so steps show on the board as they happen. */
    const runTest = async () => {
        if (!message.trim() || running || reading) return;
        setRunning(true); setResult(null); setSteps([]); setAt(0); setPlaying(false); setError(null); setElapsed(0);
        let id: string | null = null;
        try {
            id = (await gql(`mutation($id:ID,$r:JSON!,$m:String!,$f:[AiComboRunFile!],$s:String){ startAiComboRun(id:$id, root:$r, message:$m, files:$f, session:$s) }`,
                { id: meta.id, r: flowToTree(nodes, edges).root, m: message, f: files, s: session })).startAiComboRun as string;
            runRef.current = id;
            const got: Step[] = [];
            for (;;) {
                await new Promise((r) => setTimeout(r, 700));
                if (runRef.current !== id) return; // left the page
                const r = (await gql(`query($run:ID!,$from:Int){ aiComboRun(run:$run, from:$from){ done reply ms steps { path via_parent status text ms } } }`,
                    { run: id, from: got.length })).aiComboRun;
                got.push(...r.steps.map(toStep));
                setSteps([...got]);
                setAt(Math.max(0, got.length - 1));
                setElapsed(r.ms);
                if (r.done) { setResult({ reply: r.reply, ms: r.ms }); break; }
            }
        } catch (e: any) {
            setError(e.message);
        } finally {
            if (runRef.current === id) runRef.current = null;
            setRunning(false);
        }
    };
    const stopTest = () => {
        if (runRef.current) gql(`mutation($run:ID!){ stopAiComboRun(run:$run) }`, { run: runRef.current }).catch((e) => setError(e.message));
    };
    // Leaving the page stops a run that's still going, so it doesn't keep spending tokens.
    useEffect(() => () => {
        const id = runRef.current;
        runRef.current = null;
        if (id) gql(`mutation($run:ID!){ stopAiComboRun(run:$run) }`, { run: id }).catch(() => {});
    }, []);
    useEffect(() => {
        if (running) logEnd.current?.scrollIntoView({ block: 'nearest' });
    }, [steps, running]);
    const runSim = () => {
        setSteps(simulate(nodes, edges,
            (r) => (down.has(refKey(r)) ? 'marked down for this run' : refProblem(r, conns)),
            (d: LinkNode) => nodeProblems(d, conns, combos, meta.id)[0] ?? null));
        setAt(0);
        setPlaying(true);
    };
    // Every model the connected agents can use, for the outage switches.
    const models = useMemo(() => {
        const out = new Map<string, { ref: Ref; users: string[] }>();
        nodes.forEach((n) => {
            if (n.data.kind !== 'agent' || loose.has(n.id)) return;
            [n.data, ...n.data.fallback].forEach((r) => {
                const k = refKey(r);
                if (!out.has(k)) out.set(k, { ref: { connection_id: r.connection_id, model: r.model }, users: [] });
                if (!out.get(k)!.users.includes(n.data.name)) out.get(k)!.users.push(n.data.name);
            });
        });
        return [...out.entries()];
    }, [nodes, loose]);
    const sel = nodes.find((n) => n.id === selected);
    const others = combos.filter((c) => c.id !== meta.id);
    const picked = sel?.data.kind === 'agent' ? sel.data.skills ?? [] : [];
    const setPicked = (next: string[]) => sel && updateData(sel.id, { skills: next.length ? next : undefined });
    const localProblems = nodes.flatMap((n) => nodeProblems(n.data, conns, combos, meta.id).map((p) => `"${n.data.name || 'Unnamed'}": ${p}`));
    if (loading) return <div className="flex flex-1 items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;
    const paletteItem = (item: Palette, icon: React.ReactNode, label: string, hint: string) => (
        <button type="button" draggable key={item.kind === 'combo' ? item.combo_id : 'agent'}
            onDragStart={(e) => { e.dataTransfer.setData(DND, JSON.stringify(item)); e.dataTransfer.effectAllowed = 'move'; }}
            onClick={() => addNode(item, undefined, sel?.data.kind === 'agent' ? sel.id : ROOT)}
            title="Drag onto the board, or click to add under the selected agent"
            className="w-full flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-left cursor-grab active:cursor-grabbing hover:border-primary/60 transition-colors">
            <GripVertical className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            {icon}
            <span className="min-w-0">
                <span className="block text-xs font-medium text-foreground truncate">{label}</span>
                <span className="block text-[10px] text-muted-foreground truncate">{hint}</span>
            </span>
        </button>
    );
    const menuItem = (label: string, icon: React.ReactNode, run: () => void, danger = false) => (
        <button type="button" role="menuitem" key={label} onClick={() => { setMenu(null); run(); }}
            className={cn('w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left hover:bg-muted', danger ? 'text-destructive' : 'text-foreground')}>
            {icon}{label}
        </button>
    );
    const menuItems = () => {
        if (!menu) return [];
        if (menu.kind === 'pane') return [
            menuItem('Add agent here', <Bot className="w-3.5 h-3.5" />, () => addNode({ kind: 'agent' }, menu.at)),
            menuItem('Tidy up', <LayoutGrid className="w-3.5 h-3.5" />, tidy),
        ];
        if (menu.kind === 'edge') return [menuItem('Remove connection', <Unplug className="w-3.5 h-3.5" />, () => removeEdges([menu.id]), true)];
        const n = nodes.find((x) => x.id === menu.id);
        if (!n) return [];
        const d = n.data;
        const kids = edges.filter((e) => e.source === n.id).length;
        const parent = edges.find((e) => e.target === n.id);
        return [
            d.kind === 'agent' && kids < MAX_CHILDREN && menuItem('Add sub-agent', <Plus className="w-3.5 h-3.5" />, () => addNode({ kind: 'agent' }, undefined, n.id)),
            d.kind === 'agent' && d.fallback.length < MAX_FALLBACK && menuItem('Add backup model', <Plus className="w-3.5 h-3.5" />, () => {
                updateData(n.id, { fallback: [...d.fallback, firstRef(conns)] });
                setSelected(n.id);
                setTab('details');
            }),
            d.kind === 'combo' && menuItem('Open that combo', <ExternalLink className="w-3.5 h-3.5" />, () => { window.location.href = `/proxy/combo/${d.combo_id}`; }),
            parent && menuItem('Disconnect', <Unplug className="w-3.5 h-3.5" />, () => removeEdges([parent.id])),
            n.id !== ROOT && menuItem(kids ? 'Delete (sub-agents move up)' : 'Delete', <Trash2 className="w-3.5 h-3.5" />, () => removeNodes([n.id]), true),
            n.id !== ROOT && kids > 0 && menuItem('Delete with its sub-agents', <Trash2 className="w-3.5 h-3.5" />, () => removeNodes([n.id, ...descendants(n.id)], false), true),
        ].filter(Boolean);
    };
    const saveState = saving ? { cls: 'text-muted-foreground', icon: <Loader2 className="w-3 h-3 animate-spin" />, text: 'Saving…' }
        : blocker && (dirty || !meta.id) ? { cls: 'text-warning', icon: <AlertTriangle className="w-3 h-3" />, text: `Not saved: ${blocker}` }
        : dirty && rev === failedRev ? { cls: 'text-destructive', icon: <AlertTriangle className="w-3 h-3" />, text: 'Save failed, see the message below' }
        : dirty ? { cls: 'text-muted-foreground', icon: <Loader2 className="w-3 h-3 animate-spin" />, text: 'Saving…' }
        : { cls: 'text-success', icon: <Check className="w-3 h-3" />, text: 'All changes saved' };
    return (
        <Board.Provider value={{ conns, combos, skills, selfId: meta.id, loose, status, live: current ? new Set([...live, current.node]) : live, addChild: (id) => addNode({ kind: 'agent' }, undefined, id) }}>
            <div className="flex flex-1 flex-col min-h-0">
                <header className="flex items-center gap-3 px-4 py-2.5 border-b border-border flex-wrap">
                    <a href="/proxy/combo" className={cn(iconBtn, 'flex items-center gap-1 text-xs')}><ArrowLeft className="w-3.5 h-3.5" /> Combos</a>
                    <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground truncate">{meta.name || 'New combo'}</div>
                        <div className="text-[11px] font-mono text-muted-foreground truncate">combo/{meta.slug || '…'}</div>
                    </div>
                    <span role="status" title={saveState.text} className={cn('flex items-center gap-1 text-[11px] min-w-0 max-w-md', saveState.cls)}>
                        <span className="shrink-0">{saveState.icon}</span><span className="truncate">{saveState.text}</span>
                    </span>
                    <div className="ml-auto flex items-center gap-2">
                        {meta.id && (
                            <label className="flex items-center gap-1.5 text-xs text-muted-foreground mr-1" title="This combo answers the in-app AI Assistant. Only one combo can: switching it on here takes it off the other.">
                                <Switch checked={isChat} disabled={busy} onChange={toggleChat} className={switchCls}><span className={switchThumbCls} /></Switch> Use as AI Assistant chat
                            </label>
                        )}
                        <button type="button" onClick={tidy} className={secondaryBtn} title="Lay the tree out neatly"><LayoutGrid className="w-3 h-3" /> Tidy up</button>
                        {meta.id && <button type="button" onClick={remove} disabled={busy} className={cn(secondaryBtn, 'hover:text-destructive')}><Trash2 className="w-3 h-3" /> Delete combo</button>}
                    </div>
                </header>
                {error && (
                    <div className="mx-4 mt-3 p-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg whitespace-pre-line flex gap-2">
                        <span className="flex-1">{error.split(' · ').join('\n')}</span>
                        <button type="button" onClick={() => setError(null)} aria-label="Dismiss" className="self-start"><X className="w-3.5 h-3.5" /></button>
                    </div>
                )}
                <div className="flex flex-1 min-h-0">
                    <aside className="hidden md:flex w-56 shrink-0 flex-col gap-2 border-r border-border p-3 overflow-auto">
                        <h3 className="text-[11px] font-semibold text-muted-foreground">Add to board</h3>
                        {paletteItem({ kind: 'agent' }, <Bot className="w-4 h-4 text-primary shrink-0" />, 'Agent', 'A model with its own job')}
                        {others.length > 0 && <h3 className="text-[11px] font-semibold text-muted-foreground pt-2">Reuse a combo</h3>}
                        {others.map((c) => paletteItem({ kind: 'combo', combo_id: c.id, name: c.name }, <Link2 className="w-4 h-4 text-primary shrink-0" />, c.name, `combo/${c.slug}`))}
                        <div className="mt-auto pt-3 space-y-1.5 text-[11px] text-muted-foreground leading-relaxed">
                            <p><b className="text-foreground">Sub-agent</b>: press + on an agent, or drag a line from its bottom dot into empty space.</p>
                            <p><b className="text-foreground">Connect</b>: drag from an agent’s bottom dot onto another node.</p>
                            <p><b className="text-foreground">Right-click</b> a node, line or empty space for more. Changes save by themselves.</p>
                        </div>
                    </aside>
                    <div ref={boardRef} className="relative flex-1 min-w-0" onDrop={onDrop} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}>
                        <ReactFlow<FlowNode>
                            nodes={nodes} edges={shownEdges} nodeTypes={nodeTypes}
                            onNodesChange={handleNodesChange} onEdgesChange={handleEdgesChange} onConnect={onConnect} onConnectEnd={onConnectEnd}
                            onNodeClick={(_, n) => { setSelected(n.id); setTab('details'); setMenu(null); }} onPaneClick={() => { setSelected(null); setMenu(null); }}
                            onNodeContextMenu={(e, n) => { e.preventDefault(); setSelected(n.id); setTab('details'); setMenu({ ...menuAt(e), kind: 'node', id: n.id }); }}
                            onEdgeContextMenu={(e, ed) => { e.preventDefault(); setMenu({ ...menuAt(e), kind: 'edge', id: ed.id }); }}
                            onPaneContextMenu={(e) => { e.preventDefault(); setMenu({ ...menuAt(e), kind: 'pane', at: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) }); }}
                            onMoveStart={() => setMenu(null)}
                            deleteKeyCode={null} fitView fitViewOptions={{ padding: 0.3, maxZoom: 1 }}
                            defaultEdgeOptions={{ type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed }, style: { strokeWidth: 2 } }}
                            colorMode={document.documentElement.classList.contains('dark') ? 'dark' : 'light'}>
                            <Background gap={20} />
                            <Controls />
                            <MiniMap pannable zoomable />
                        </ReactFlow>
                        {menu && (
                            <div role="menu" style={{ left: menu.x, top: menu.y }} onContextMenu={(e) => e.preventDefault()}
                                className="absolute z-20 w-52 rounded-lg border border-border bg-popover py-1 shadow-xl">
                                {menuItems()}
                            </div>
                        )}
                        {notice && (
                            <div role="status" className="absolute top-3 left-1/2 -translate-x-1/2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-foreground shadow-lg">{notice}</div>
                        )}
                    </div>
                    <aside className="w-80 shrink-0 border-l border-border flex flex-col min-h-0">
                        <div className="flex border-b border-border text-xs">
                            {(['details', 'simulate'] as const).map((t) => (
                                <button type="button" key={t} onClick={() => setTab(t)}
                                    className={cn('flex-1 py-2.5 capitalize', tab === t ? 'text-foreground border-b-2 border-primary -mb-px' : 'text-muted-foreground hover:text-foreground/75')}>
                                    {t === 'details' ? (sel ? 'Node' : 'Combo') : 'Simulate'}
                                </button>
                            ))}
                        </div>
                        <div className="flex-1 overflow-auto p-3 space-y-3">
                            {tab === 'simulate' ? (
                                <>
                                    <div className="grid grid-cols-2 rounded-lg bg-muted p-0.5 text-xs">
                                        {([['test', 'Test with a message'], ['dry', 'Dry run']] as const).map(([m, label]) => (
                                            <button type="button" key={m} onClick={() => setMode(m)}
                                                className={cn('rounded-md py-1.5', mode === m ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground/75')}>{label}</button>
                                        ))}
                                    </div>
                                    {mode === 'test' ? (
                                        <>
                                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                                                Sends a real message through the board as it is now, saved or not. The models are really called, so this can cost tokens.
                                                The lead decides which attached files each sub-agent gets, and sub-agents it asks for together run at the same time.
                                            </p>
                                            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={20000} aria-label="Test message"
                                                placeholder="e.g. Summarise the attached report and list the open issues"
                                                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) runTest(); }}
                                                className={cn(inputCls, 'text-xs resize-y')} />
                                            <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
                                                className="rounded-lg border border-dashed border-border p-2.5 text-center text-[11px] text-muted-foreground">
                                                <label className="cursor-pointer text-primary hover:underline">
                                                    <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
                                                    Attach files
                                                </label>{' '}or drop them here
                                                <div className="text-[10px] mt-0.5">JSON, CSV, Markdown, text, code, PDF, Word, Excel, images</div>
                                            </div>
                                            {(files.length > 0 || reading > 0) && (
                                                <ul className="space-y-1">
                                                    {files.map((f, i) => (
                                                        <li key={i} className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-xs">
                                                            {f.data ? <ImageIcon className="w-3.5 h-3.5 text-primary shrink-0" /> : <FileText className="w-3.5 h-3.5 text-primary shrink-0" />}
                                                            <span className="min-w-0 flex-1">
                                                                <span className="block truncate text-foreground">{f.name}</span>
                                                                <span className="block text-[10px] text-muted-foreground">{f.data ? 'Sent as an image' : `${f.text!.length.toLocaleString()} characters of text`}</span>
                                                            </span>
                                                            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} className={cn(iconBtn, 'hover:text-destructive')}>
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </li>
                                                    ))}
                                                    {reading > 0 && <li className="flex items-center gap-2 px-2 text-[11px] text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Reading {reading} file{reading > 1 ? 's' : ''}…</li>}
                                                </ul>
                                            )}
                                            <div className="flex gap-1.5">
                                                <button type="button" onClick={runTest} disabled={running || reading > 0 || !message.trim()} className={primaryBtn} title="Ctrl+Enter">
                                                    {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />} {running ? `Running… ${Math.round(elapsed / 1000)}s` : 'Send'}
                                                </button>
                                                {running && (
                                                    <button type="button" onClick={stopTest} className={cn(secondaryBtn, 'hover:text-destructive')}><Square className="w-3 h-3" /> Stop</button>
                                                )}
                                                {!running && meta.id && result && (
                                                    <button type="button" onClick={() => { setSession(crypto.randomUUID()); setResult(null); setSteps(null); }} className={secondaryBtn}
                                                        title="With the combo's memory on, test messages continue one conversation">
                                                        <RotateCcw className="w-3 h-3" /> New conversation
                                                    </button>
                                                )}
                                                {!running && steps && at < steps.length - 1 && <button type="button" onClick={() => { setPlaying(false); setAt(steps.length - 1); }} className={secondaryBtn}><SkipForward className="w-3 h-3" /> All</button>}
                                            </div>
                                            {result && (
                                                <div className="rounded-lg border border-border bg-background p-2.5">
                                                    <div className="flex justify-between text-[10px] text-muted-foreground mb-1"><span>Reply</span><span>{(result.ms / 1000).toFixed(1)}s</span></div>
                                                    <div className="text-xs whitespace-pre-wrap break-words text-foreground max-h-80 overflow-auto">{result.reply || 'No reply: see the steps below.'}</div>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                    <>
                                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                                        A dry run: nothing is sent to any model. It follows a request through the board: each agent tries its model, then its backups,
                                        then hands work to its sub-agents. At run time the lead only calls the sub-agents it needs.
                                    </p>
                                    <div>
                                        <span className={labelCls}>Pretend these models are down</span>
                                        <div className="space-y-1">
                                            {models.map(([k, { ref, users }]) => {
                                                const broken = refProblem(ref, conns);
                                                return (
                                                    <label key={k} className="flex items-start gap-2 rounded-md border border-border px-2 py-1.5 text-xs cursor-pointer hover:bg-muted/40">
                                                        <input type="checkbox" className="mt-0.5 accent-destructive" checked={down.has(k) || !!broken} disabled={!!broken}
                                                            onChange={() => { setDown((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; }); setSteps(null); setPlaying(false); }} />
                                                        <span className="min-w-0">
                                                            <span className="block font-mono truncate text-foreground">{ref.model || '(none)'}</span>
                                                            <span className="block text-[10px] text-muted-foreground truncate">{broken ? `Already broken: ${broken}` : `Used by ${users.join(', ')}`}</span>
                                                        </span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    <div className="flex gap-1.5">
                                        {!steps || at >= steps.length - 1 ? (
                                            <button type="button" onClick={runSim} className={primaryBtn}><Play className="w-3 h-3" /> {steps ? 'Run again' : 'Run'}</button>
                                        ) : (
                                            <button type="button" onClick={() => setPlaying((p) => !p)} className={primaryBtn}>{playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />} {playing ? 'Pause' : 'Resume'}</button>
                                        )}
                                        {steps && at < steps.length - 1 && <button type="button" onClick={() => { setPlaying(false); setAt((a) => a + 1); }} className={secondaryBtn}><SkipForward className="w-3 h-3" /> Step</button>}
                                        {steps && <button type="button" onClick={() => { setSteps(null); setPlaying(false); }} className={secondaryBtn}><RotateCcw className="w-3 h-3" /> Clear</button>}
                                    </div>
                                    </>
                                    )}
                                    {steps && (
                                        <ol className="space-y-1">
                                            {steps.slice(0, at + 1).map((s, i) => (
                                                <li key={i}>
                                                    <button type="button" onClick={() => { setPlaying(false); setAt(i); }}
                                                        className={cn('w-full text-left flex gap-2 rounded-md px-2 py-1 text-xs', i === at ? 'bg-info/10 text-foreground' : 'text-muted-foreground hover:bg-muted/40')}>
                                                        <span className={cn('mt-1.5 w-1.5 h-1.5 rounded-full shrink-0', s.status === 'ok' ? 'bg-success' : s.status === 'fail' ? 'bg-destructive' : s.status === 'skip' ? 'bg-muted-foreground' : 'bg-info')} />
                                                        <span className="min-w-0 flex-1">{s.text}</span>
                                                        {s.ms !== undefined && (
                                                            <span className={cn('shrink-0 tabular-nums text-[10px] pt-px', s.ms >= 15_000 ? 'text-warning' : 'text-muted-foreground')}
                                                                title={s.edge ? 'How long this sub-agent took, with its own sub-agents' : 'How long this model took to answer'}>
                                                                {s.ms < 1000 ? `${s.ms}ms` : `${(s.ms / 1000).toFixed(1)}s`}
                                                            </span>
                                                        )}
                                                    </button>
                                                </li>
                                            ))}
                                            <li ref={logEnd} aria-hidden />
                                        </ol>
                                    )}
                                </>
                            ) : sel ? (
                                <>
                                    <label className="block">
                                        <span className={labelCls}>{sel.id === ROOT ? 'Lead name' : 'Name'}</span>
                                        <input value={sel.data.name} maxLength={60} onChange={(e) => updateData(sel.id, { name: e.target.value })} className={cn(inputCls, 'font-medium')} />
                                    </label>
                                    {sel.data.kind === 'combo' ? (
                                        <label className="block">
                                            <span className={labelCls}>Runs combo</span>
                                            <select value={sel.data.combo_id} className={inputCls} onChange={(e) => updateData(sel.id, { combo_id: e.target.value })}>
                                                {!others.some((c) => sel.data.kind === 'combo' && c.id === sel.data.combo_id) && <option value={sel.data.combo_id}>Pick a combo</option>}
                                                {others.map((c) => <option key={c.id} value={c.id}>{c.name} · combo/{c.slug}</option>)}
                                            </select>
                                            <a href={`/proxy/combo/${sel.data.combo_id}`} className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
                                                <ExternalLink className="w-3 h-3" /> Open that combo
                                            </a>
                                        </label>
                                    ) : (
                                        <>
                                            <div><span className={labelCls}>Model</span><RefPicker value={sel.data} conns={conns} onChange={(r) => updateData(sel.id, r)} /></div>
                                            <label className="block">
                                                <span className={labelCls}>Instructions</span>
                                                <textarea value={sel.data.instructions} rows={6} maxLength={20000} onChange={(e) => updateData(sel.id, { instructions: e.target.value })}
                                                    placeholder={sel.id === ROOT ? 'How the lead plans and when it hands work to its sub-agents…' : 'What this sub-agent does…'}
                                                    className={cn(inputCls, 'text-xs resize-y')} />
                                            </label>
                                            <div>
                                                <span className={labelCls}>Skills{picked.length ? ` (${picked.length} of ${MAX_SKILLS})` : ''}</span>
                                                {skills.length === 0 ? (
                                                    <p className="text-[11px] text-muted-foreground">No skills downloaded yet. <a href="/agentic/skills" className="text-primary hover:underline">Get skills</a></p>
                                                ) : (
                                                    <div className="space-y-1.5">
                                                        {picked.length > 0 && (
                                                            <div className="flex flex-wrap gap-1">
                                                                {picked.map((id) => {
                                                                    const k = skills.find((x) => x.id === id);
                                                                    return (
                                                                        <span key={id} title={k?.description} className="inline-flex items-center gap-1 max-w-full rounded-md bg-primary/15 pl-2 pr-0.5 py-0.5 text-[11px] text-primary">
                                                                            <Sparkles className="w-3 h-3 shrink-0" /><span className="truncate">{k?.name ?? 'missing skill'}</span>
                                                                            <button type="button" aria-label={`Remove skill ${k?.name ?? id}`} className="p-0.5 rounded-md hover:bg-primary/25"
                                                                                onClick={() => setPicked(picked.filter((x) => x !== id))}>
                                                                                <X className="w-3 h-3" />
                                                                            </button>
                                                                        </span>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                        {picked.length < MAX_SKILLS && skills.some((k) => !picked.includes(k.id)) && (
                                                            <select value="" className={inputCls} aria-label="Add a skill" onChange={(e) => e.target.value && setPicked([...picked, e.target.value])}>
                                                                <option value="">Add a skill…</option>
                                                                {skills.filter((k) => !picked.includes(k.id)).map((k) => <option key={k.id} value={k.id} title={k.description}>{k.name}</option>)}
                                                            </select>
                                                        )}
                                                    </div>
                                                )}
                                                <span className="block mt-1 text-[10px] text-muted-foreground leading-relaxed">A skill’s instructions are added to this agent’s prompt, whatever model or provider it uses.</span>
                                            </div>
                                            {edges.some((e) => e.source === sel.id) && (
                                                <label className="block">
                                                    <span className={labelCls}>Sub-agents</span>
                                                    <select value={sel.data.handoff ?? ''} className={inputCls}
                                                        onChange={(e) => updateData(sel.id, { handoff: e.target.value === 'pick' || e.target.value === 'race' ? e.target.value : undefined })}>
                                                        <option value="">Answer alone; ask all at once only for big tasks</option>
                                                        <option value="race">Race: first answer that passes a check wins</option>
                                                        <option value="pick">Its model decides whom to ask, and when</option>
                                                    </select>
                                                    {sel.data.handoff === 'race' && (
                                                        <span className="block mt-1 text-[10px] text-muted-foreground leading-relaxed">
                                                            This agent’s model checks each answer as it arrives (and it must be valid JSON if the request asks for JSON).
                                                            The first one that passes is used and the others are stopped; a rejected answer is retried up to 3 times.
                                                        </span>
                                                    )}
                                                </label>
                                            )}
                                            <div className="grid grid-cols-2 gap-2">
                                                <label className="block">
                                                    <span className={labelCls}>Thinking</span>
                                                    <select value={sel.data.think ?? ''} className={inputCls}
                                                        onChange={(e) => updateData(sel.id, { think: (e.target.value || undefined) as Think | undefined })}>
                                                        <option value="">Model default</option>
                                                        <option value="off">Off (fastest)</option>
                                                        <option value="low">Low</option>
                                                        <option value="medium">Medium</option>
                                                        <option value="high">High (slowest)</option>
                                                    </select>
                                                </label>
                                                <label className="block">
                                                    <span className={labelCls}>Time limit (seconds)</span>
                                                    <input type="number" min={10} max={600} step={5} placeholder="60" value={sel.data.timeout ?? ''} className={inputCls}
                                                        onChange={(e) => updateData(sel.id, { timeout: e.target.value === '' ? undefined : Number(e.target.value) })} />
                                                </label>
                                            </div>
                                            <p className="text-[10px] text-muted-foreground -mt-1.5 leading-relaxed">
                                                Thinking only changes reasoning models (gpt-oss, nemotron…): less thinking answers faster. If a model takes longer than the time limit, the next backup takes over.
                                            </p>
                                            <div className="space-y-2">
                                                <span className={labelCls}>Backup models, tried in order if the model fails</span>
                                                {sel.data.fallback.map((f, i) => (
                                                    <div key={i} className="flex items-start gap-1.5">
                                                        <span className="text-[11px] text-muted-foreground pt-2 w-4 shrink-0">{i + 1}.</span>
                                                        <div className="flex-1 min-w-0">
                                                            <RefPicker value={f} conns={conns} onChange={(r) => sel.data.kind === 'agent' && updateData(sel.id, { fallback: sel.data.fallback.map((x, j) => (j === i ? r : x)) })} />
                                                        </div>
                                                        <button type="button" aria-label={`Remove backup ${i + 1}`} className={cn(iconBtn, 'hover:text-destructive')}
                                                            onClick={() => sel.data.kind === 'agent' && updateData(sel.id, { fallback: sel.data.fallback.filter((_, j) => j !== i) })}>
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ))}
                                                {sel.data.fallback.length < MAX_FALLBACK && (
                                                    <button type="button" onClick={() => sel.data.kind === 'agent' && updateData(sel.id, { fallback: [...sel.data.fallback, firstRef(conns)] })} className={secondaryBtn}>
                                                        <Plus className="w-3 h-3" /> Backup model
                                                    </button>
                                                )}
                                            </div>
                                        </>
                                    )}
                                    {nodeProblems(sel.data, conns, combos, meta.id).map((p) => (
                                        <div key={p} className="flex gap-1.5 text-xs text-warning"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />{p}</div>
                                    ))}
                                    <div className="flex gap-1.5 flex-wrap pt-1 border-t border-border">
                                        {sel.data.kind === 'agent' && edges.filter((e) => e.source === sel.id).length < MAX_CHILDREN && (
                                            <button type="button" onClick={() => addNode({ kind: 'agent' }, undefined, sel.id)} className={cn(secondaryBtn, 'mt-2')}><Plus className="w-3 h-3" /> Sub-agent</button>
                                        )}
                                        {sel.id !== ROOT && (
                                            <button type="button" onClick={() => removeNodes([sel.id])} className={cn(secondaryBtn, 'mt-2 hover:text-destructive')}><Trash2 className="w-3 h-3" /> Remove</button>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <>
                                    <label className="block">
                                        <span className={labelCls}>Name *</span>
                                        <input value={meta.name} maxLength={100} onChange={(e) => { setMeta({ ...meta, name: e.target.value }); changed(); }} className={inputCls} />
                                    </label>
                                    <label className="block">
                                        <span className={labelCls}>Slug * (called as combo/slug)</span>
                                        <input value={meta.slug} maxLength={60} placeholder="research-team" pattern="[a-z0-9][a-z0-9\-]*"
                                            onChange={(e) => { setMeta({ ...meta, slug: e.target.value.toLowerCase() }); changed(); }} className={cn(inputCls, 'font-mono text-xs')} />
                                    </label>
                                    <label className="block">
                                        <span className={labelCls}>Description</span>
                                        <textarea value={meta.description} rows={3} maxLength={2000} onChange={(e) => { setMeta({ ...meta, description: e.target.value }); changed(); }}
                                            className={cn(inputCls, 'text-xs resize-y')} />
                                    </label>
                                    {(localProblems.length > 0 || serverProblems.length > 0) && (
                                        <div className="p-2.5 text-xs text-warning bg-warning/10 border border-warning/30 rounded-lg space-y-0.5">
                                            {[...new Set([...localProblems, ...(dirty ? [] : serverProblems)])].map((p) => <div key={p}>{p}</div>)}
                                        </div>
                                    )}
                                    <p className="text-[11px] text-muted-foreground">Click a node on the board to edit it.</p>
                                </>
                            )}
                        </div>
                    </aside>
                </div>
            </div>
        </Board.Provider>
    );
}
