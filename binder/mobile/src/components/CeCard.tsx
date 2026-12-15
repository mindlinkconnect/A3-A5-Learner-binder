// #1 / #48 The teacher's own CE (continuing education) progress on Today: modules approved of the total, the module
// to work on next, and the next planned classroom observation. Read-only: modules are done on the web. Online only;
// hidden for a role without the CE page (the server refuses it) or a school with no modules.
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type Ce = {
    approved: number; total: number;
    modules: { number: number; title: string; unlocked: boolean; status: string | null; percent: number }[];
    next_observation: { on: string; author: string | null } | null;
};
const STATUS: Record<string, string> = { in_progress: 'in progress', submitted: 'waiting for approval', returned: 'returned to you' };

export function CeCard() {
    const [ce, setCe] = useState<Ce | null>(null);
    useFocusEffect(useCallback(() => { gql('{ binderCeTeacher }').then((d) => setCe(d.binderCeTeacher)).catch(() => setCe(null)); }, []));
    if (!ce || ce.total === 0) return null;
    // The next module: one started (or returned) first, else the first unlocked one not done yet.
    const next = ce.modules.find((m) => m.status && m.status !== 'approved') ?? ce.modules.find((m) => m.unlocked && m.status !== 'approved');
    const pct = Math.round((ce.approved / ce.total) * 100);
    return (
        <View style={s.card} accessibilityLabel={`CE modules: ${ce.approved} of ${ce.total} complete`}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={s.h2}>🎓 CE Modules</Text>
                <Text style={[s.body, { fontWeight: '700' }]}>{ce.approved} of {ce.total} complete</Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }}><View style={{ width: `${pct}%`, height: '100%', backgroundColor: C.brand }} /></View>
            {next && <Text style={s.mute}>Next: Module {next.number} · {next.title}{next.status ? ` · ${STATUS[next.status] ?? next.status}${next.status === 'in_progress' && next.percent ? ` ${next.percent}%` : ''}` : ''}</Text>}
            {ce.next_observation && <Text style={s.mute}>Classroom visit {new Date(ce.next_observation.on).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}{ce.next_observation.author ? ` with ${ce.next_observation.author}` : ''}</Text>}
            <Text style={[s.mute, { fontSize: fs(12), color: C.mute }]}>Work on modules on the web.</Text>
        </View>
    );
}
