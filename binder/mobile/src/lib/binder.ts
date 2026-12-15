// Mirrors frontend/src/components/binder/shared.tsx: the same lists, the same server rules.
import { useEffect, useState } from 'react';
import { gql, mine, ServerError } from './api';
import { kv } from './storage';

export const DIMENSIONS = [['aptitude', 'Aptitude'], ['attitude', 'Attitude'], ['academic', 'Academic']] as const;
export const SUBJECTS = ['Math', 'Literacy', 'Science', 'Filipino'];
export type BinderRules = {
    scale_max: number; bands: { proficient_min_pct: number; approaching_min_pct: number }; academic_weights: { formative: number; summative: number };
    criteria: Record<string, string[]>; observation_options: Record<string, string[]>; observation_options_fil?: Record<string, string[]>; level_hints?: Record<string, string[][]>;
};
export const keyLabel = (k: string) => k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
export const today = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

/** The school's scoring rules. Kept on the device too, so the log form opens offline. */
export function useRules() {
    const [rules, setRules] = useState<BinderRules | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        kv.get<BinderRules>(mine('rules')).then((r) => r && setRules((cur) => cur ?? r));
        gql('{ binderRules }').then((d) => { setRules(d.binderRules.rules); kv.set(mine('rules'), d.binderRules.rules); })
            .catch((e) => kv.get(mine('rules')).then((r) => !r && setError(e.message)));
    }, []);
    return { rules, error };
}

/** A read the tablet keeps a copy of for when it's offline (class lists only: never a restricted record). */
export async function cached<T>(key: string, load: () => Promise<T>, keep: (d: T) => T = (d) => d): Promise<{ data: T; offline: boolean }> {
    try { const data = await load(); kv.set(key, keep(data)); return { data, offline: false }; } catch (e) {
        const data = await kv.get<T>(key);
        if (data == null || e instanceof ServerError) throw e;
        return { data, offline: true };
    }
}
