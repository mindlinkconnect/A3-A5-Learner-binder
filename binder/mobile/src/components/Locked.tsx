// #23 Younger and first-year learners: each locked part says why and when it opens, and there is always a way to raise
// a concern at once. Shown on the learner page only when something is locked.
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { locksFor } from '../lib/young';
import { Btn, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

const month = (d: Date) => d.toLocaleDateString([], { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function LockedStates({ learner, learnerId, first, name, entries }: { learner: { date_of_birth?: string | null; enrolled_on?: string | null; created_at: string }; learnerId: string; first: string; name: string; entries: string | null }) {
    const { screen, profile } = locksFor(learner);
    if (!screen && !profile) return null;
    const row = (title: string, tag: string, why: string, extra?: string | null) => (
        <View style={{ gap: 2, paddingVertical: 6 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.body, { fontWeight: '600', flex: 1 }]}>{title}</Text>
                <Text style={{ fontSize: fs(11), fontWeight: '700', color: C.mute, backgroundColor: C.line, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>{tag}</Text>
            </View>
            <Text style={s.mute}>{why}</Text>
            {extra ? <Text style={s.mute}>{extra}</Text> : null}
        </View>
    );
    return (
        <View style={{ gap: 12 }}>
            <View style={s.card}>
                {screen && row('MLCAT wellbeing screen', 'Not eligible',
                    screen.age == null ? 'Not screened: the birth date is missing. The school office can add it.'
                        : `Under 6: observed, not screened.${screen.eligible_from ? ` Eligible from ${month(screen.eligible_from)}.` : ''}`)}
                {profile && <View style={screen ? s.sep : null}>{row('Learner profile', `🔒 ${month(profile.unlock_on)}`, 'Needs one full school year of evidence.',
                    `Evidence so far: ${profile.months} of 12 months${entries ? ` · ${entries}` : ''}`)}</View>}
            </View>
            <View style={[s.card, { backgroundColor: C.begBg, borderColor: C.beg }]}>
                <Text style={[s.body, { fontWeight: '700', color: C.beg }]}>Worried about {first} today?</Text>
                <Text style={s.body}>Concerns never wait for the year-end review. They go straight to the safeguarding lead.</Text>
                <Btn title="🚩 Log a concern now" kind="danger" onPress={() => router.push({ pathname: '/concern', params: { learner: learnerId, name } })} />
            </View>
        </View>
    );
}
