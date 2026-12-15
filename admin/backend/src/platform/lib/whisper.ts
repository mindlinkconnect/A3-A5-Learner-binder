import { config } from '../config/index.js';
import { HttpError } from './http-error.js';
// About a minute of speech as browsers record it, with room for one that ignores the bitrate it's asked for.
const MAX_AUDIO_B64 = 5_600_000; // about 4 MB
/**
 * Speech in a recording as text, from our own Whisper server (whisper/docker-compose.yml): for browsers whose speech
 * recognition is missing (Firefox) or has no service behind it (Brave, Opera), and for SDK apps (POST /v1/transcribe).
 * audio: base64, in any format ffmpeg reads (browsers record webm, ogg or mp4). language: the speaker's, e.g. en-US;
 * without it Whisper guesses, which takes about twice as long. Free: not the plan's model.
 */
export async function transcribe(audio: string, language?: string | null): Promise<string> {
    if (!config.whisper.url) throw new HttpError(503, 'Speech-to-text needs the Whisper service: set WHISPER_URL in backend/.env and start whisper/docker-compose.yml');
    if (!/^[A-Za-z0-9+/]+=*$/.test(audio)) throw new HttpError(400, 'audio: the recording as base64');
    if (audio.length > MAX_AUDIO_B64) throw new HttpError(413, 'Speech-to-text takes about a minute at most');
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(audio, 'base64')]), 'speech');
    form.append('response_format', 'json');
    const lang = language?.split('-')[0].toLowerCase();
    if (lang && /^[a-z]{2,3}$/.test(lang)) form.append('language', lang);
    // ponytail: one request at a time on the server, so recordings queue behind each other; more CPUs (or replicas) when they pile up.
    const res = await fetch(`${config.whisper.url}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(120_000) })
        .catch(() => { throw new HttpError(503, 'The speech-to-text service is not answering'); });
    const out = await res.json().catch(() => ({}));
    // Whisper answers 500 for a file ffmpeg can't read.
    if (!res.ok || typeof out.text !== 'string') throw new HttpError(422, `The recording could not be read: ${out.error ?? `HTTP ${res.status}`}`);
    // Whisper marks what isn't speech, e.g. [BLANK_AUDIO] for silence, and puts each stretch of speech on a line.
    return out.text.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}
