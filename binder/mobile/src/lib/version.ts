// #93 Update required: compares this install's version with the oldest one the server still supports.
// Plain functions so the Node test can import them.
export type VersionInfo = { min: string | null; update_by: string | null; store: { ios: string | null; android: string | null } };
export type UpdateState = { kind: 'ok' } | { kind: 'soon'; by: Date | null; min: string } | { kind: 'required'; min: string };

/** a < b for dotted numeric versions ("1.2.10" > "1.2.9"); missing parts count as 0, anything after "-" is ignored. */
export function older(a: string, b: string): boolean {
    const p = (v: string) => v.split('-')[0].split('.').map((x) => parseInt(x, 10) || 0);
    const [x, y] = [p(a), p(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
    return false;
}

/** Old install: a banner until the deadline, then it stops (no deadline set = banner only). */
export function updateState(info: VersionInfo | null, current: string, now = new Date()): UpdateState {
    if (!info?.min || !older(current, info.min)) return { kind: 'ok' };
    const by = info.update_by ? new Date(info.update_by) : null;
    if (by && !isNaN(+by) && now >= by) return { kind: 'required', min: info.min };
    return { kind: 'soon', by: by && !isNaN(+by) ? by : null, min: info.min };
}
