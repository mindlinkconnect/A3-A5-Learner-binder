import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Sparkles, X, Send, Loader2, AlertTriangle } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
interface Message {
    role: 'user' | 'assistant';
    text: string;
    offline?: boolean;
}
/** **bold**, *italic* and `code` inside a line, nested; React escapes the rest, so a reply can't inject HTML. */
function inline(s: string): ReactNode[] {
    return s.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g).map((p, i) =>
        p.length > 4 && p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{inline(p.slice(2, -2))}</strong>
            : p.length > 2 && p.startsWith('`') && p.endsWith('`') ? <code key={i} className="px-1 rounded-md bg-background/60 text-[12px] break-all">{p.slice(1, -1)}</code>
                : p.length > 2 && p.startsWith('*') && p.endsWith('*') ? <em key={i}>{inline(p.slice(1, -1))}</em>
                    : p);
}
/** The combo answers in Markdown: one paragraph, heading or list item per line, indents dropped (the panel is narrow). */
// ponytail: line-level Markdown only; tables and code blocks show as plain lines — use react-markdown if replies need them.
export function Markdown({ text }: { text: string }) {
    return <>{text.trim().split('\n').map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-2" />;
        const heading = line.match(/^#{1,6}\s+(.*)$/);
        if (heading) return <p key={i} className="font-semibold">{inline(heading[1])}</p>;
        const bullet = line.match(/^[-*+]\s+(.*)$/);
        if (bullet) return <p key={i} className="pl-3 -indent-3">• {inline(bullet[1])}</p>;
        return <p key={i}>{inline(line)}</p>;
    })}</>;
}
// The business questions are answered only as far as the role can see (backend ai/businessTools.ts)
const SUGGESTIONS = [
    'What were our sales yesterday, by store?',
    'What sold best this week?',
    'Who stands out on the Alerts this week, and why?',
    'What should we order for the next week?',
    'What is my role and access level?',
];
export function AiAssistantPanel({ onClose }: { onClose: () => void }) {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const scrollRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, [messages]);
    const ask = useMutation({
        mutationFn: async (question: string) => {
            const res = await api.post('/graphql', {
                query: `mutation($q: String!){ askErp(question: $q){ answer used_agent } }`,
                variables: { q: question },
            });
            if (res.data.errors) throw new Error(res.data.errors[0]?.message);
            return res.data.data.askErp as { answer: string; used_agent: boolean };
        },
        onSuccess: (data) => {
            setMessages((m) => [...m, { role: 'assistant', text: data.answer, offline: !data.used_agent }]);
        },
        onError: (err: any) => {
            setMessages((m) => [...m, { role: 'assistant', text: err.message ?? 'Something went wrong.', offline: true }]);
        },
    });
    const send = (text?: string) => {
        const question = (text ?? input).trim();
        if (!question || ask.isPending) return;
        setMessages((m) => [...m, { role: 'user', text: question }]);
        setInput('');
        ask.mutate(question);
    };
    return (
        <div className="w-[360px] md:w-[400px] shrink-0 border-l border-border bg-transparent flex flex-col shadow-sm z-10 transition-all duration-300 ease-in-out">
            <div className="h-14 border-b border-border flex items-center justify-between px-4 shrink-0">
                <h3 className="font-semibold flex items-center gap-2 text-sm">
                    <Sparkles className="w-4 h-4 text-primary" />
                    AI Assistant
                </h3>
                <button
                    onClick={onClose}
                    className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
            <div className="flex flex-col h-full overflow-hidden p-4">
                <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar">
                    {messages.length === 0 && (
                        <div className="bg-muted/50 rounded-xl p-4 text-sm text-foreground space-y-3">
                            <p>Hi! Ask me about <strong>the business</strong> (sales, best sellers, stock, alerts, what to order, who clocked in) or about <strong>your account</strong>. I only see what your role can open.</p>
                            <div className="space-y-1.5">
                                {SUGGESTIONS.map((s) => (
                                    <button key={s} onClick={() => send(s)}
                                        className="block w-full text-left text-xs px-2.5 py-1.5 rounded-lg bg-background/60 border border-border/60 text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors">
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {messages.map((m, i) => (
                        <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                            <div className={
                                m.role === 'user'
                                    ? 'max-w-[85%] rounded-xl px-3 py-2 text-sm bg-primary text-primary-foreground whitespace-pre-wrap break-words'
                                    : 'max-w-[90%] min-w-0 rounded-xl px-3 py-2 text-sm bg-muted/60 text-foreground break-words'
                            }>
                                {m.offline && (
                                    <span className="flex items-center gap-1 text-[10px] text-warning mb-1">
                                        <AlertTriangle className="w-3 h-3" /> assistant unavailable
                                    </span>
                                )}
                                {m.role === 'assistant' ? <Markdown text={m.text} /> : m.text}
                            </div>
                        </div>
                    ))}
                    {ask.isPending && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> thinking…
                        </div>
                    )}
                </div>
                <div className="pt-4 mt-auto">
                    <div className="relative">
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && send()}
                            placeholder="Ask about sales, stock, staff or your account…"
                            className="w-full bg-muted/50 border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring pr-12"
                        />
                        <button
                            onClick={() => send()}
                            disabled={ask.isPending || !input.trim()}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-40 transition-colors"
                        >
                            {ask.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}