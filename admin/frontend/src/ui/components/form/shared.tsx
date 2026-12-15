// Form helpers, option lists and lookups shared across apps (HR, Binder, POS pages).
import { useEffect, useState, type ReactNode } from 'react';
import { gql, inputCls, labelCls } from '../erp/_shared';
import { useOrgStore } from '../../store/useOrgStore';

export type Option = readonly [string, string];
export const optionLabel = (list: Option[], v?: string | null) => list.find(([k]) => k === v)?.[1] ?? v ?? '—';
/** A date-only field (stored at UTC midnight) shown as that calendar day, whatever the viewer's timezone. */
export const fmtDay = (s?: string | null) => (s ? new Date(`${s.slice(0, 10)}T00:00`).toLocaleDateString() : '—');
export const dayInput = (s?: string | null) => (s ? s.slice(0, 10) : '');
export const localInput = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);
/** Form values: blank strings become null so optional fields clear. */
export const blanksToNull = <T extends Record<string, unknown>>(o: T) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])) as { [K in keyof T]: T[K] | null };

export function Select({ value, onChange, options, empty, className }: { value: string; onChange: (v: string) => void; options: Option[]; empty?: string; className?: string }) {
    return (
        <select value={value} onChange={(e) => onChange(e.target.value)} className={className ?? inputCls}>
            {empty !== undefined && <option value="">{empty}</option>}
            {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
    );
}
/** A labelled control: the label wraps it, so screen readers and clicks find the input. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
    return <label className={`block ${className ?? ''}`}><span className={labelCls}>{label}</span>{children}</label>;
}
export const cardCls = 'rounded-xl border border-border bg-card';

type Location = { id: string; name: string; type: string; is_active: boolean };
type Member = { user_id: string; first_name: string; last_name: string; email: string };
/** The active company's open locations (schools and sites) as select options. */
export function useLocations() {
    const company = useOrgStore((s) => s.company);
    const [rows, setRows] = useState<Location[]>([]);
    useEffect(() => {
        if (!company?.id) return;
        gql(`query($c:String!){ orgLocations(company_id:$c){ id name type is_active } }`, { c: company.id })
            .then((d) => setRows(d.orgLocations ?? [])).catch(() => setRows([]));
    }, [company?.id]);
    return rows.filter((l) => l.is_active).map((l): Option => [l.id, `${l.name} (${l.type})`]);
}
/** The active company's members, for staff and care-team picks. */
export function useMembers() {
    const company = useOrgStore((s) => s.company);
    const [rows, setRows] = useState<Member[]>([]);
    useEffect(() => {
        if (!company?.id) return;
        gql(`query($c:String!){ orgMembers(company_id:$c){ user_id first_name last_name email } }`, { c: company.id })
            .then((d) => setRows(d.orgMembers ?? [])).catch(() => setRows([]));
    }, [company?.id]);
    return rows.map((m): Option => [m.user_id, `${m.first_name} ${m.last_name}`.trim() || m.email]);
}
