// #38 Search: learners, evidence, lessons and standards. The server returns only what this account may open (its own
// classes and care team); restricted records are never searchable. Online only.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { gql } from '../lib/api';
import { Avatar, Chip, ErrorText, Input, Loading, s } from '../lib/ui';

type Hit = { kind: 'learner' | 'evidence' | 'lesson' | 'standard'; id: string; title: string; detail: string; link: string };
const GROUPS = [['learner', 'Learners'], ['evidence', 'Evidence'], ['lesson', 'Lessons'], ['standard', 'Standards']] as const;
/** The web link the server gives, as the phone screen that shows it (standards have no phone screen). */
const target = (h: Hit): Href | null => {
    const learner = h.link.match(/^\/binder\/learners\/([^/?]+)/)?.[1];
    if (learner) return { pathname: '/learner/[id]', params: { id: learner, name: h.title } };
    return h.kind === 'lesson' ? { pathname: '/lesson/[id]', params: { id: h.id } } : null;
};

export default function Search() {
    const [q, setQ] = useState('');
    const [kind, setKind] = useState<Hit['kind'] | 'all'>('all');
    const [hits, setHits] = useState<Hit[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const term = q.trim();
        if (term.length < 2) { setHits(null); return; }
        let live = true;
        // Waits for a pause in typing so each letter isn't a request.
        const t = setTimeout(() => {
            setBusy(true);
            gql('query($q:String!){ binderSearch(q:$q) }', { q: term })
                .then((d) => { if (live) { setHits(d.binderSearch); setError(null); } })
                .catch((e) => live && setError(e.message)).finally(() => live && setBusy(false));
        }, 300);
        return () => { live = false; clearTimeout(t); };
    }, [q]);
    const count = (k: Hit['kind']) => hits?.filter((h) => h.kind === k).length ?? 0;
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <Input accessibilityLabel="Search" placeholder="🔍 Search learners, evidence, lessons…" value={q} onChangeText={setQ} autoFocus autoCorrect={false} returnKeyType="search" />
            <View style={s.wrap}>
                <Chip label="All" on={kind === 'all'} onPress={() => setKind('all')} />
                {GROUPS.slice(0, 3).map(([k, l]) => <Chip key={k} label={hits ? `${l} · ${count(k)}` : l} a11y={l} on={kind === k} onPress={() => setKind(k)} />)}
            </View>
            <ErrorText message={error} />
            {busy && !hits ? <Loading /> : !hits ? <Text style={s.mute}>Type at least 2 letters.</Text> : hits.length === 0 ? <Text style={s.mute}>Nothing found for "{q.trim()}".</Text> : (
                GROUPS.filter(([k]) => (kind === 'all' || kind === k) && count(k) > 0).map(([k, l]) => (
                    <View key={k} style={{ gap: 6 }}>
                        <Text style={s.label}>{l}</Text>
                        <View style={s.card}>
                            {hits.filter((h) => h.kind === k).map((h, i) => {
                                const to = target(h);
                                return (
                                    <Pressable key={h.id} disabled={!to} onPress={() => to && router.push(to)} accessibilityRole={to ? 'link' : 'text'} accessibilityLabel={`${h.title}, ${h.detail}`}
                                        style={({ pressed }) => [s.row, { paddingVertical: 8, minHeight: 44, opacity: pressed ? 0.6 : 1 }, i > 0 && s.sep]}>
                                        {k === 'learner' || k === 'evidence' ? <Avatar name={h.title} /> : null}
                                        <View style={{ flex: 1 }}><Text style={[s.body, { fontWeight: '600' }]}>{h.title}</Text><Text style={s.mute} numberOfLines={2}>{h.detail}</Text></View>
                                        {to && <Text style={s.mute}>›</Text>}
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>
                ))
            )}
            <Text style={s.mute}>🔒 Only your own classes appear. Restricted records are never searchable.</Text>
        </ScrollView>
    );
}
