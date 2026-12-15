// Option lists and lookups shared by the /binder pages. Values match backend/src/modules/binder.
import { useEffect, useState } from 'react';
import { gql } from '@tracker/ui/components/erp/_shared.tsx';
import type { Option } from '@tracker/ui/components/form/shared.tsx';
export { Select, Field, cardCls, fmtDay, dayInput, blanksToNull, optionLabel, useLocations, useMembers, type Option } from '@tracker/ui/components/form/shared.tsx';

export const LEVELS: Option[] = [['CASA', 'Casa'], ['ILC', 'ILC (SPED)'], ['GENED', 'General Education']];
export const DIMENSIONS: Option[] = [['aptitude', 'Aptitude'], ['attitude', 'Attitude'], ['academic', 'Academic']];
export const BANDS: Option[] = [['proficient', 'Proficient'], ['approaching', 'Approaching'], ['beginner', 'Beginner']];
export const LEARNER_STATUSES: Option[] = [['active', 'Active'], ['inactive', 'Inactive'], ['archived', 'Archived']];
export const CARE_ROLES: Option[] = [['teacher', 'Teacher'], ['counselor', 'Counselor'], ['assistant', 'Assistant']];
export type BinderRules = {
    scale_max: number; bands: { proficient_min_pct: number; approaching_min_pct: number }; academic_weights: { formative: number; summative: number };
    criteria: Record<string, string[]>; observation_options: Record<string, string[]>;
};
/** attention → Attention, peer_interaction → Peer interaction */
export const keyLabel = (k: string) => (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' ');
export const learnerName = (s: { first_name: string; last_name: string; preferred_name?: string | null }) => `${s.preferred_name || s.first_name} ${s.last_name}`;

/** The subjects offered as one-tap chips on an entry (mockup #2); any other subject can still be typed. */
export const SUBJECTS = ['Math', 'Literacy', 'Science', 'Filipino'];
export const initials = (name: string) => name.split(/\s+/).map((w) => w.charAt(0)).join('').slice(0, 2).toUpperCase();

/** A band's colors, from Tracker's tokens: proficient green, approaching amber, beginner red (mockup's pills). */
export const BAND_TEXT: Record<string, string> = { proficient: 'text-success', approaching: 'text-warning', beginner: 'text-destructive' };
export const BAND_BG: Record<string, string> = { proficient: 'bg-success', approaching: 'bg-warning', beginner: 'bg-destructive' };
export function BandPill({ band }: { band: string }) {
    const label = BANDS.find(([k]) => k === band)?.[1] ?? band;
    return <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full ${BAND_TEXT[band] ?? 'text-muted-foreground'} ${band === 'proficient' ? 'bg-success/15' : band === 'approaching' ? 'bg-warning/15' : band === 'beginner' ? 'bg-destructive/10' : 'bg-muted'}`}>{label}</span>;
}

/** A score as a ring with its number in the middle (mockup #3). */
export function ScoreRing({ pct, band, label }: { pct: number | null; band?: string; label: string }) {
    const r = 23, c = 2 * Math.PI * r;
    return (
        <svg viewBox="0 0 56 56" className="w-14 h-14 shrink-0" role="img" aria-label={pct == null ? `${label}: no entries` : `${label} ${pct} percent`}>
            <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" className="stroke-muted" />
            {pct != null && <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" strokeLinecap="round" stroke="currentColor" className={band ? BAND_TEXT[band] : 'text-primary'}
                strokeDasharray={`${(Math.min(pct, 100) / 100) * c} ${c}`} transform="rotate(-90 28 28)" />}
            <text x="28" y="28" textAnchor="middle" dominantBaseline="central" className="fill-foreground text-[15px] font-bold">{pct == null ? '—' : Math.round(pct)}</text>
        </svg>
    );
}

export function useBinderRules() {
    const [rules, setRules] = useState<BinderRules | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { gql(`{ binderRules }`).then((d) => setRules(d.binderRules.rules)).catch((e) => setError(e.message)); }, []);
    return { rules, error };
}
