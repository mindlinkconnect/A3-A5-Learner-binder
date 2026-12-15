// #7 A voice note (or typed words) about one learner → its words, and with the Binder's AI on, one draft observation
// that must quote the teacher and point at a real criterion. Nothing is saved; the recording isn't kept.
import { beforeEach, describe, expect, it, vi } from 'vitest';

let aiOn = true;
let reply = '';
const transcribe = vi.fn(async (_a: string, _l?: string | null) => 'Lia labeled four pond animals and explained why frogs need both water and land.');
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: {
    company: { findUnique: vi.fn(async () => ({ settings: { binder_ai: aiOn } })) },
} }));
// The chat AI is MCP's (ai/setup.ts)
vi.mock('@tracker/platform/ai/setup.js', () => ({ chatSetup: vi.fn(async () => ({ combo: { id: 'k1', slug: 'chat', company_id: 'c1', root: { kind: 'agent', model: 'm' } }, conns: [], combos: [], skills: [] })) }));
vi.mock('@tracker/platform/lib/whisper.js', () => ({ transcribe }));
vi.mock('@tracker/platform/ai/run.js', async (orig) => ({ ...(await orig<any>()), runCombo: async () => ({ reply, steps: [] }), modelCaller: () => null }));
vi.mock('../src/modules/binder/progress.js', async (orig) => ({ ...(await orig<any>()),
    learnerFor: async () => ({ companyId: 'c1', learner: { id: 'lia', first_name: 'Lia', last_name: 'Bautista', preferred_name: null } }),
    rulesOf: async () => ({ rules: { criteria: { aptitude: ['Transfer to new tasks'], attitude: ['Curiosity'], academic: ['Accuracy'] } } }),
}));
const { draftCapture } = await import('../src/modules/binder/classnote.js');
const said = 'Lia labeled four pond animals and explained why frogs need both water and land.';

beforeEach(() => { aiOn = true; transcribe.mockClear(); });

describe('drafting from a voice note', () => {
    it('turns the recording into words, and drafts one observation quoting them', async () => {
        reply = JSON.stringify({ observations: [{ learner: 1, criterion: 1, text: 'Lia explained why frogs need water and land.', quote: 'explained why frogs need both water and land' }] });
        const r = await draftCapture({} as any, 'lia', { audio: 'AAAA', lang: 'en-US' });
        expect(transcribe).toHaveBeenCalledWith('AAAA', 'en-US');
        expect(r).toMatchObject({ transcript: said, ai: true, draft: { text: 'Lia explained why frogs need water and land.', criterion: 'aptitude:Transfer to new tasks' } });
    });
    it('drops a draft that quotes words the teacher never said', async () => {
        reply = JSON.stringify({ observations: [{ learner: 1, criterion: 1, text: 'Lia is gifted.', quote: 'she is the best in class' }] });
        expect((await draftCapture({} as any, 'lia', { text: said })).draft).toBeNull();
    });
    it('gives back just the words when the AI is off, and needs no recording for typed words', async () => {
        aiOn = false;
        expect(await draftCapture({} as any, 'lia', { text: said })).toEqual({ transcript: said, ai: false, draft: null });
        expect(transcribe).not.toHaveBeenCalled();
    });
});
