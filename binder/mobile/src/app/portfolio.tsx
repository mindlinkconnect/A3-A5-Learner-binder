// #45 Portfolio from More: every piece from the learners this teacher teaches or supports, newest first, with the same
// approve / share / remove as on a learner's page, and the mockup's filters: a learner, a subject, a quarter, and the
// pieces learners picked for the showcase (#86) with how many have picked. The server decides which learners those are.
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { gql } from '../lib/api';
import { Portfolio, type Evidence } from '../components/Portfolio';
import { Chip, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

export default function AllPortfolio() {
    const [tick, setTick] = useState(0);
    const [rows, setRows] = useState<Evidence[]>([]);
    const [terms, setTerms] = useState<Record<string, string>>({});
    const [stars, setStars] = useState<{ ids: Set<string>; picked: number; learners: number; label: string } | null>(null);
    const [learner, setLearner] = useState('');
    const [choosing, setChoosing] = useState(false);
    const [subject, setSubject] = useState('');
    const [term, setTerm] = useState('');
    const [star, setStar] = useState(false);
    useFocusEffect(useCallback(() => {
        gql('{ binderTerms }').then((d) => setTerms(Object.fromEntries(d.binderTerms.map((t: any) => [t.id, `Q${t.quarter}`])))).catch(() => {});
        // Each class's showcase picks this quarter; a role that can't see them just gets no ⭐ filter.
        gql('{ binderHome }').then(async ({ binderHome: h }) => {
            const all = await Promise.all(h.classes.map((c: any) => gql('query($c:ID!){ binderShowcase(class_id:$c) }', { c: c.id }).then((r) => r.binderShowcase).catch(() => null)));
            const got = all.filter(Boolean);
            if (!got.length) return setStars(null);
            setStars({
                ids: new Set(got.flatMap((x: any) => x.rows.map((r: any) => r.pick?.evidence_id).filter(Boolean))),
                picked: got.reduce((n: number, x: any) => n + x.picked, 0), learners: got.reduce((n: number, x: any) => n + x.learners, 0),
                label: got[0].term.label,
            });
        }).catch(() => {});
    }, [tick]));
    const learners = useMemo(() => [...new Map(rows.map((r) => [r.learner_id, r.learner_name ?? ''])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);
    const subjects = useMemo(() => [...new Set(rows.map((r) => r.subject).filter((x): x is string => !!x))].sort(), [rows]);
    const quarters = useMemo(() => [...new Set(rows.map((r) => r.term_id).filter((x): x is string => !!x && !!terms[x]))], [rows, terms]);
    const filter = (e: Evidence) => (!learner || e.learner_id === learner) && (!subject || e.subject === subject) && (!term || e.term_id === term) && (!star || !!stars?.ids.has(e.id));
    const any = !!(learner || subject || term || star);
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={false} onRefresh={() => setTick((t) => t + 1)} />} keyboardShouldPersistTaps="handled">
            <Text style={s.mute}>Your classes' portfolios. Drafts wait for a teacher to approve them; add new pieces from a learner's page.</Text>
            <View style={s.wrap}>
                <Chip label={`${learner ? learners.find(([id]) => id === learner)?.[1] ?? 'Learner' : 'All learners'} ${choosing ? '▴' : '▾'}`} a11y="Choose a learner" on={!!learner} onPress={() => setChoosing(!choosing)} />
                {subjects.map((x) => <Chip key={x} label={x} on={subject === x} onPress={() => setSubject(subject === x ? '' : x)} />)}
                {quarters.map((id) => <Chip key={id} label={terms[id]} on={term === id} onPress={() => setTerm(term === id ? '' : id)} />)}
                {stars && <Chip label="⭐ Showcase" on={star} onPress={() => setStar(!star)} />}
            </View>
            {choosing && (
                <View style={s.wrap}>
                    <Chip label="All learners" on={!learner} onPress={() => { setLearner(''); setChoosing(false); }} />
                    {learners.map(([id, name]) => <Chip key={id} label={name} on={learner === id} onPress={() => { setLearner(id); setChoosing(false); }} />)}
                </View>
            )}
            {any && <Text accessibilityRole="button" onPress={() => { setLearner(''); setSubject(''); setTerm(''); setStar(false); }} style={{ color: C.brand, fontWeight: '600', fontSize: fs(13) }}>Clear filters</Text>}
            <Portfolio reload={tick} filter={any ? filter : undefined} starred={stars?.ids} onLoaded={setRows} />
            {stars && stars.learners > 0 && (
                <View style={s.card} accessibilityLabel={`${stars.label} showcase picks: ${stars.picked} of ${stars.learners} learners have chosen a piece`}>
                    <Text style={s.h2}>⭐ {stars.label} Showcase picks</Text>
                    <Text style={s.mute}>{stars.picked} of {stars.learners} learners have chosen a piece. Learners choose with you on the web.</Text>
                </View>
            )}
        </ScrollView>
    );
}
