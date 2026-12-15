import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Plus, Workflow } from 'lucide-react';
import { cn } from '@tracker/ui/lib/utils.ts';
import { Switch } from '@headlessui/react';
import { switchCls, switchThumbCls } from '@tracker/ui/lib/ui.ts';
import { gql, primaryBtn } from '@tracker/ui/components/proxy/ProvidersManagement.tsx';
import { COMBO, LOAD, enabledModels, type Combo, type ComboNode, type Connection } from './combo-graph';
const countAgents = (n: ComboNode): number => (n.kind === 'combo' ? 1 : 1 + n.children.reduce((s, c) => s + countAgents(c), 0));
export function ComboManagement() {
    const [combos, setCombos] = useState<Combo[]>([]);
    const [conns, setConns] = useState<Connection[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    useEffect(() => {
        gql(LOAD)
            .then((d) => { setCombos(d.aiCombos); setConns(d.aiProviderConnections); })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, []);
    const saved = (c: Combo) => setCombos((cs) => (cs.some((x) => x.id === c.id) ? cs.map((x) => (x.id === c.id ? c : x)) : [...cs, c]));
    const toggle = async (c: Combo) => {
        setBusyId(c.id); setError(null);
        try {
            saved((await gql(`mutation($id:ID!,$a:Boolean!){ setAiComboActive(id:$id, is_active:$a){ ${COMBO} } }`, { id: c.id, a: !c.is_active })).setAiComboActive);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setBusyId(null);
        }
    };
    const noModels = !loading && !conns.some((c) => c.is_active && enabledModels(c).length > 0);
    return (
        <div className="flex-1 overflow-auto">
            <div className="p-6 space-y-6">
                <div className="flex items-end justify-between gap-4 flex-wrap">
                    <div>
                        <h1 className="text-xl font-semibold text-foreground">Combos</h1>
                        <p className="text-xs text-muted-foreground mt-0.5">Group provider models into a lead agent with sub-agents. A combo can reuse another combo as a sub-agent.</p>
                    </div>
                    {loading || noModels ? <button disabled className={primaryBtn}><Plus className="w-3.5 h-3.5" /> New combo</button> : <a href="/proxy/combo/new" className={primaryBtn}><Plus className="w-3.5 h-3.5" /> New combo</a>}
                </div>
                {noModels && (
                    <div className="p-3 text-sm text-warning bg-warning/10 border border-warning/30 rounded-lg">
                        No enabled models yet — connect a provider on the <a href="/proxy/provider" className="underline">Providers</a> page first.
                    </div>
                )}
                {error && <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg">{error}</div>}
                {loading ? (
                    <div className="flex items-center justify-center h-40"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : combos.length === 0 ? (
                    <div className="px-4 py-12 text-center text-sm text-muted-foreground rounded-xl border border-dashed border-border">No combos yet.</div>
                ) : (
                    <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
                        {combos.map((c) => (
                            <div key={c.id} className="rounded-xl border border-border bg-card p-3 flex flex-col gap-2 hover:border-primary/50 transition-colors">
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <Workflow className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                    <a href={`/proxy/combo/${c.id}`} className="block min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
                                        <div className={cn('text-sm font-medium truncate', c.is_active ? 'text-foreground' : 'text-muted-foreground line-through')}>{c.name}</div>
                                        <div className="text-[11px] font-mono text-muted-foreground truncate">combo/{c.slug}</div>
                                    </a>
                                    <Switch checked={c.is_active} disabled={busyId === c.id} onChange={() => toggle(c)}
                                        aria-label={`${c.is_active ? 'Disable' : 'Enable'} ${c.name}`} className={switchCls}><span className={switchThumbCls} /></Switch>
                                </div>
                                {c.description && <p className="text-xs text-muted-foreground line-clamp-2">{c.description}</p>}
                                <div className="flex items-center gap-2 text-xs mt-auto">
                                    <span className="text-muted-foreground">{countAgents(c.root)} agents</span>
                                    {c.is_chat && <span className="px-1.5 py-0.5 rounded-md bg-primary/15 text-primary text-[10px]">AI Assistant</span>}
                                    {c.problems.length > 0 && (
                                        <span className="flex items-center gap-1 text-warning" title={c.problems.join('\n')}>
                                            <AlertTriangle className="w-3 h-3" /> {c.problems.length} {c.problems.length === 1 ? 'problem' : 'problems'}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
