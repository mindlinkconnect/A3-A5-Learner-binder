/** #34 The code from a pasted invite link (…/family-invite?code=…, …/staff-invite?code=…) or a bare code, and which kind the link says. */
export function parseInvite(raw: string): { code: string; kind: 'family' | 'staff' | null } {
    const v = raw.trim();
    const code = v.match(/[?&]code=([^&#\s]+)/)?.[1] ?? v;
    const kind = /staff-invite/.test(v) ? 'staff' : /family-invite/.test(v) ? 'family' : null;
    return { code: decodeURIComponent(code), kind };
}
