import { afterEach, expect, it, vi } from 'vitest';
import { config } from '../../src/platform/config/index.js';
import { transcribe } from '../../src/platform/lib/whisper.js';
const AUDIO = Buffer.from('opus').toString('base64');
const whisper = (reply: () => Promise<Response>) => {
    config.whisper.url = 'http://whisper:9999';
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => reply());
    vi.stubGlobal('fetch', fetch);
    return fetch;
};
const answers = (status: number, body: unknown) => whisper(async () => new Response(JSON.stringify(body), { status }));
const fails = (p: Promise<unknown>, status: number, message: string) => expect(p).rejects.toMatchObject({ status, message: expect.stringContaining(message) });
afterEach(() => {
    vi.unstubAllGlobals();
    config.whisper.url = '';
});
it('sends the recording and its language to Whisper, and gives back the speech only', async () => {
    const fetch = answers(200, { text: ' [BLANK_AUDIO]\n Hello there.\n And more.\n' });
    expect(await transcribe(AUDIO, 'en-US')).toBe('Hello there. And more.');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('http://whisper:9999/inference');
    const form = init.body as FormData;
    expect(form.get('language')).toBe('en');
    expect(await (form.get('file') as Blob).text()).toBe('opus');
});
it('lets Whisper guess a language it isn\'t given in a form it knows', async () => {
    const fetch = answers(200, { text: 'hi' });
    await transcribe(AUDIO, 'not a language');
    expect((fetch.mock.calls[0][1].body as FormData).has('language')).toBe(false);
});
it('refuses without the service, what isn\'t base64, and more than about a minute', async () => {
    await fails(transcribe(AUDIO), 503, 'WHISPER_URL');
    const fetch = answers(200, { text: 'hi' });
    await fails(transcribe('data:audio/webm;base64,AAAA'), 400, 'base64');
    await fails(transcribe('A'.repeat(6_000_000)), 413, 'about a minute');
    expect(fetch).not.toHaveBeenCalled();
});
it('says why Whisper failed, or that it isn\'t there', async () => {
    answers(500, { error: 'FFmpeg conversion failed.' });
    await fails(transcribe(AUDIO), 422, 'FFmpeg conversion failed.');
    whisper(() => Promise.reject(new TypeError('fetch failed')));
    await fails(transcribe(AUDIO), 503, 'not answering');
});
