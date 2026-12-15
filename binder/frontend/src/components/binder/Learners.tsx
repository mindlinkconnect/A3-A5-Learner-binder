// /binder/learners (backend binder/service.ts): the school's learners (mockup #44, #100). Managers enroll and edit;
// teachers and counselors see the learners of their classes and care teams. A learner's page holds the A³ profile.
import { useEffect, useState } from 'react';
import { GraduationCap, Loader2, Check, X } from 'lucide-react';
import { DataTable } from '@tracker/ui/components/utils/table.tsx';
import { gql, inputCls, btnPrimary, btnGhost, ErrorBanner, PageHeader, StatusBadge } from '@tracker/ui/components/erp/_shared.tsx';
import { LEARNER_STATUSES, CARE_ROLES, DIMENSIONS, LEVELS, BAND_BG, BANDS, Field, Select, blanksToNull, fmtDay, optionLabel, learnerName, useLocations } from './shared';

export type Learner = {
    id: string; first_name: string; last_name: string; preferred_name: string | null; learner_number: string | null;
    date_of_birth: string | null; level_code: string | null; grade_label: string | null; status: string; location_name: string | null;
    care_team: { user_id: string; name: string; role: string }[];
    last_observed: string | null;
    /** Current quarter's band per dimension: only for learners you teach or support; undefined otherwise */
    bands?: Record<string, string | null> | null;
};
const STALE_DAYS = 14;
const daysSince = (iso: string | null) => (iso ? Math.floor((Date.now() - +new Date(`${iso.slice(0, 10)}T00:00:00Z`)) / 864e5) : null);
export const LEARNER_FORM = { first_name: '', last_name: '', preferred_name: '', learner_number: '', date_of_birth: '', level_code: '', grade_label: '', location_id: '' };

/** The name, number, birthday, level and school fields, for create (here) and edit (learner page). */
export function LearnerFields({ form, set }: { form: typeof LEARNER_FORM; set: (k: keyof typeof LEARNER_FORM, v: string) => void }) {
    const locations = useLocations();
    const input = (k: keyof typeof LEARNER_FORM, type = 'text') => <input type={type} value={form[k]} onChange={(e) => set(k, e.target.value)} className={inputCls} />;
    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Field label="First name *">{input('first_name')}</Field>
            <Field label="Last name *">{input('last_name')}</Field>
            <Field label="Preferred name">{input('preferred_name')}</Field>
            <Field label="Learner number">{input('learner_number')}</Field>
            <Field label="Date of birth">{input('date_of_birth', 'date')}</Field>
            <Field label="Level"><Select value={form.level_code} onChange={(v) => set('level_code', v)} options={LEVELS} empty="— None —" /></Field>
            <Field label="Grade">{input('grade_label')}</Field>
            <Field label="School / site"><Select value={form.location_id} onChange={(v) => set('location_id', v)} options={locations} empty="— None —" /></Field>
        </div>
    );
}

export function BinderLearners() {
    const [rows, setRows] = useState<Learner[]>([]);
    const [status, setStatus] = useState('active');
    const [show, setShow] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState(LEARNER_FORM);
    const [busy, setBusy] = useState(false);
    const load = async () => {
        setLoading(true); setError(null);
        try {
            const d = await gql(`query($s:String){ binderLearners(status:$s) }`, { s: status || null });
            setRows(d.binderLearners ?? []);
        } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };
    useEffect(() => { load(); }, [status]);
    const create = async () => {
        if (!form.first_name.trim() || !form.last_name.trim()) return alert('First and last name are required.');
        setBusy(true);
        try {
            const d = await gql(`mutation($i:JSON!){ saveBinderLearner(input:$i) }`, { i: blanksToNull(form) });
            window.location.href = `/binder/learners/${d.saveBinderLearner.id}`;
        } catch (e: any) { alert(e.message); setBusy(false); }
    };
    const shown = show === 'stale' ? rows.filter((s) => { const d = daysSince(s.last_observed); return d == null || d >= STALE_DAYS; }) : rows;
    const table = shown.map((s) => ({
        id: s.id, name: learnerName(s), number: s.learner_number ?? '—', level: s.level_code ? optionLabel(LEVELS, s.level_code) : '—', grade: s.grade_label ?? '—',
        school: s.location_name ?? '—', born: fmtDay(s.date_of_birth),
        team: s.care_team.map((m) => `${m.name} (${optionLabel(CARE_ROLES, m.role)})`).join(', ') || '—', status: s.status,
        last: s.last_observed, bands: s.level_code === 'CASA' ? 'casa' : s.bands,
    }));
    return (
        <div className="p-6 h-full flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
                <PageHeader icon={<GraduationCap className="w-5 h-5 text-primary" />} title="Learners" subtitle={`Learners you can see · ${rows.length}`} />
                <div className="flex gap-2">
                    <Select value={show} onChange={setShow} options={[['stale', `Not observed in ${STALE_DAYS} days`]]} empty="Everyone" className={`${inputCls} w-52`} />
                    <Select value={status} onChange={setStatus} options={LEARNER_STATUSES} empty="All records" className={`${inputCls} w-40`} />
                </div>
            </div>
            <ErrorBanner message={error} />
            {creating && (
                <div className="rounded-xl border border-primary/40 bg-card p-4 space-y-3 shrink-0">
                    <h2 className="text-sm font-semibold text-foreground">New learner</h2>
                    <LearnerFields form={form} set={(k, v) => setForm((f) => ({ ...f, [k]: v }))} />
                    <p className="text-xs text-muted-foreground">Next, put the learner in a class and add the care team on their page: observations and A³ scores are open only to their teachers and care team.</p>
                    <div className="flex gap-2">
                        <button onClick={create} disabled={busy} className={btnPrimary}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Create learner</button>
                        <button onClick={() => setCreating(false)} className={btnGhost}><X className="w-3 h-3" /> Cancel</button>
                    </div>
                </div>
            )}
            <DataTable
                type="formal"
                data={table as any}
                loading={loading}
                permission={{ can_read: true, can_create: true }}
                checkbox={false}
                pagination={[true, 25]}
                search
                emptyText="No learners yet. A manager enrolls them here; teachers see the learners of their classes."
                column_hide={['id']}
                toolkit={[{ title: 'Add Learner', icon: 'plus', action: { type: 'function', fn: () => setCreating(true) } }]}
                columns={[
                    { key: 'name', title: 'Name', sortable: true, render: (_: unknown, r: any) => <a href={`/binder/learners/${r.id}`} className="text-primary hover:underline">{r.name}</a> },
                    { key: 'number', title: 'Number', width: '110px', sortable: true },
                    { key: 'level', title: 'Level', width: '130px', sortable: true },
                    { key: 'grade', title: 'Grade', width: '100px', sortable: true },
                    { key: 'school', title: 'School / site', sortable: true },
                    { key: 'last', title: 'Last observed', width: '130px', render: (v: unknown) => { const d = daysSince(v as string | null); return <span className={d == null || d >= STALE_DAYS ? 'text-warning' : ''}>{d == null ? 'Never' : d === 0 ? 'Today' : `${d} day${d === 1 ? '' : 's'} ago`}</span>; } },
                    { key: 'bands', title: 'A³', width: '120px', render: (v: unknown) => <BandChips bands={v as Learner['bands']} /> },
                    { key: 'born', title: 'Born', width: '110px' },
                    { key: 'team', title: 'Care team' },
                    { key: 'status', title: 'Record', width: '100px', render: (v: unknown) => <StatusBadge value={String(v)} /> },
                ]}
            />
        </div>
    );
}

/** The three A³ bands as small chips (mockup #44). Nothing for learners you don't teach or support. */
function BandChips({ bands }: { bands: Learner['bands'] }) {
    if (bands === undefined) return null;
    if ((bands as unknown) === 'casa') return <span className="text-xs text-muted-foreground">Work cycles</span>;
    if (!bands) return <span className="text-xs text-muted-foreground">No entries</span>;
    return (
        <span className="flex gap-1">
            {DIMENSIONS.map(([d, label]) => {
                const b = bands[d];
                return <span key={d} title={`${label}: ${b ? optionLabel(BANDS, b) : 'no entries'}`} aria-label={`${label}: ${b ? optionLabel(BANDS, b) : 'no entries'}`}
                    className={`inline-grid place-items-center w-7 h-5 rounded text-[10px] font-semibold ${b ? `${BAND_BG[b]} text-white` : 'bg-muted text-muted-foreground'}`}>{label.slice(0, 2)}</span>;
            })}
        </span>
    );
}
