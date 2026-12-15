const AI_AGENT_URL = (process.env.AI_AGENT_URL || 'http://localhost:1119').replace(/\/+$/, '');
const AI_AGENT_API_KEY = process.env.AI_AGENT_API_KEY || '';
export interface AgentAnswer {
    answer: string;
    available: boolean;
}
export async function askAgent(question: string, systemPrompt?: string, timeoutMs = 60_000): Promise<AgentAnswer> {
    if (!AI_AGENT_API_KEY) {
        return { answer: 'AI agent is not configured (AI_AGENT_API_KEY missing).', available: false };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${AI_AGENT_URL}/api/agent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': AI_AGENT_API_KEY },
            body: JSON.stringify({ question, system_prompt: systemPrompt, format: 'plain' }),
            signal: controller.signal,
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            return { answer: `AI agent error (${res.status}): ${text.slice(0, 300)}`, available: false };
        }
        return { answer: (await res.text()).trim(), available: true };
    } catch (err: any) {
        const reason = err?.name === 'AbortError' ? 'timed out' : 'is offline';
        return { answer: `AI agent ${reason} — start it with \`npm run dev\` in ai_agent/ (port ${AI_AGENT_URL.split(':').pop()}).`, available: false };
    } finally {
        clearTimeout(timer);
    }
}