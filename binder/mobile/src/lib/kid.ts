// Kid mode talks to the server's /kid routes (backend binder/voice.ts) with the class's Kid mode token, never a
// staff session.
import { session } from './api';

export const MOODS: [string, string, string][] = [['happy', '😀', 'Happy'], ['okay', '🙂', 'Okay'], ['worried', '😟', 'Worried'], ['sad', '😢', 'Sad'], ['angry', '😠', 'Angry'], ['tired', '😴', 'Tired']];
export const LEARNING: [string, string, string][] = [['starting', '🌱', 'Just starting'], ['growing', '🌿', 'Growing'], ['strong', '🌳', 'Strong']];
export const FEELINGS: [string, string, string][] = [['great', '😀', 'Great'], ['okay', '🙂', 'Okay'], ['hard', '😟', 'Hard']];
export const NEXT_STEPS: [string, string, string][] = [['keep_going', '💪', 'Keep going'], ['try_new_way', '🔄', 'Try a new way'], ['ask_for_help', '🙋', 'Ask for help']];
export const PRAISE: [string, string, string][] = [['helped_me', '🤝', 'Helped me'], ['listened', '👂', 'Listened'], ['shared_ideas', '💡', 'Shared ideas'], ['kind_words', '💬', 'Kind words']];

export class KidError extends Error { constructor(message: string, public status: number) { super(message); } }

export async function kidFetch(token: string, path: string, body?: unknown) {
    let r: Response;
    try {
        r = await fetch(`${session.server}/kid/${path}`, {
            method: body ? 'POST' : 'GET',
            headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch { throw new KidError("The tablet isn't connected. Ask your teacher.", 0); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new KidError(data.error ?? 'Something went wrong', r.status);
    return data;
}
