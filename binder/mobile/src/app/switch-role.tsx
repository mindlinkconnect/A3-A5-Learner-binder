// #36 Switch role: one account, two apps. A staff member who is also a parent uses the app as staff or as the parent of
// their own children. Each role shows only what that role may see (the server checks), and switching is logged.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { gql } from '../lib/api';
import { useAuth, type Kind } from '../lib/auth';
import { Btn, ErrorText, Loading, s } from '../lib/ui';
import { C, fs } from '../lib/theme';

type Option = { k: Kind; title: string; hint: string };

export default function SwitchRole() {
    const { kind, switchTo } = useAuth();
    const [options, setOptions] = useState<Option[] | null>(null);
    const [pick, setPick] = useState<Kind | null>(kind);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        Promise.all([
            gql('{ binderHome }').then((d) => (d.binderHome?.classes ?? []).map((c: { name: string }) => c.name).join(' · ')).catch(() => ''),
            gql('{ familyHome }').then((d) => d.familyHome?.children ?? []).catch(() => []),
        ]).then(([classes, children]: [string, { first_name: string; grade: string | null }[]]) => setOptions([
            { k: 'staff', title: 'School staff', hint: classes || 'Today, learners, pacing' },
            ...(children.length ? [{ k: 'family' as Kind, title: `Parent of ${children.map((c) => c.first_name).join(' and ')}`, hint: ['Family app', ...new Set(children.map((c) => c.grade).filter(Boolean))].join(' · ') }] : []),
        ]));
    }, []);
    const go = async () => {
        if (!pick || pick === kind) return router.back();
        setBusy(true);
        try { await switchTo(pick); router.replace(pick === 'family' ? '/family' : '/'); }
        catch (e: any) { setError(e.message); setBusy(false); }
    };
    if (!options) return <Loading />;
    return (
        <ScrollView contentContainerStyle={s.screen}>
            <Text style={s.h1}>Use the app as…</Text>
            <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Use the app as">
                {options.map((o) => (
                    <Pressable key={o.k} onPress={() => setPick(o.k)} accessibilityRole="radio" aria-checked={pick === o.k} accessibilityLabel={o.title}
                        style={[s.card, s.row, { borderWidth: 1.5, borderColor: pick === o.k ? C.brand : C.line }]}>
                        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: pick === o.k ? C.brand : C.line, alignItems: 'center', justifyContent: 'center' }}>
                            {pick === o.k && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.brand }} />}
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={[s.body, { fontWeight: '700' }]}>{o.title}{o.k === kind ? <Text style={[s.mute, { fontSize: fs(12) }]}> · now</Text> : null}</Text>
                            <Text style={s.mute}>{o.hint}</Text>
                        </View>
                    </Pressable>
                ))}
            </View>
            {options.length < 2 && <Text style={s.mute}>No children are linked to this account. The school links a parent's account to their child.</Text>}
            <Text style={s.mute}>🔒 Each role shows only what that role may see. Switching is logged.</Text>
            <ErrorText message={error} />
            <Btn title="Switch" busy={busy} disabled={!pick || pick === kind} onPress={go} />
        </ScrollView>
    );
}
