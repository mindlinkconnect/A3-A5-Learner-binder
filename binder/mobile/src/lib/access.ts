// What this account may open, as an administrator set it in Security → Roles And Permission: the same routes as the
// web (Security → Routes, the Binder and Family groups), so one setting decides both apps. The phone uses it to show
// only the tabs and menu rows whose route the role can read, and only the buttons whose save it may make (create or
// update, on any of the pages the server checks for that save: nav.ts SAVES). The server checks every request against
// the same routes anyway, so this is about not offering what would be refused.
// Kept per user on the device, so the menus stay the same offline. Until the first answer, everything shows (the
// server still refuses what isn't allowed).
import { useEffect, useState } from 'react';
import { gql, mine, session } from './api';
import { kv } from './storage';
import { allows, rightsOf, SAVES, type Nav, type Rights } from './nav';

let allowed: Record<string, Rights> | null = null;
let loadedFor: string | null = null;
const listeners = new Set<(a: Record<string, Rights> | null) => void>();
const tell = () => listeners.forEach((l) => l(allowed));

/** Reads this account's routes for its app (binder or family), keeping the last answer for offline. */
export async function loadAccess(domain: 'binder' | 'family') {
    if (loadedFor !== session.userId) { allowed = null; loadedFor = session.userId; const kept = await kv.get<Record<string, Rights>>(mine(`access.${domain}`)); if (kept && !Array.isArray(kept)) { allowed = kept; tell(); } }
    try {
        const d = await gql<{ myNavigation: Nav[] }>('query($d:String){ myNavigation(domain:$d) { route_path can_read can_create can_update children { route_path can_read can_create can_update } } }', { d: domain });
        allowed = rightsOf(d.myNavigation);
        await kv.set(mine(`access.${domain}`), allowed);
        tell();
    } catch { /* offline, or the server is older: keep what we had */ }
}

/**
 * can(path): may this account open the route? save(kind): may it make that kind of save (nav.ts SAVES)? Both are true
 * until the first answer arrives.
 */
export function useAccess(domain: 'binder' | 'family') {
    const [a, setA] = useState(allowed);
    useEffect(() => { listeners.add(setA); loadAccess(domain); return () => { listeners.delete(setA); }; }, [domain]);
    const can = (path: string) => allows(a, [path], 'read');
    can.save = (kind: keyof typeof SAVES) => allows(a, SAVES[kind], 'save');
    return can;
}
