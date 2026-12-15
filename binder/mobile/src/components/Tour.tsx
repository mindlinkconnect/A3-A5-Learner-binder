// #94 First-run tour: three short cards on an account's first sign-in on this device, different for staff and
// families. Kept per account and not cleared by signing out, so it shows once, not after every sign-in.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { session } from '../lib/api';
import { kv } from '../lib/storage';
import { Btn } from '../lib/ui';
import { C, fs } from '../lib/theme';

const CARDS = {
    staff: [
        ['⏱', 'Log in a minute', "Tap a learner, change only what's different, and save. It works offline too."],
        ['👀', 'Your class at a glance', 'Today shows who has no entry yet, who needs attention, and what is waiting to send.'],
        ['🚩', 'Concerns never wait', 'Log a concern from Today or a learner\'s page. It goes to the safeguarding lead at once, never as a draft.'],
    ],
    family: [
        ['📖', "Your child's week", 'Stories and photos from class, and how the quarter went, in plain words.'],
        ['✍️', 'Forms in the app', 'Read each consent form in full and sign it here. You can change your mind later.'],
        ['🛡', 'Your data, your choices', 'See who can open your child\'s records and ask for a copy or a correction under Privacy.'],
    ],
} as const;

export function Tour({ kind }: { kind: 'staff' | 'family' }) {
    const key = `binder.tour.${session.userId}`;
    const [show, setShow] = useState(false);
    const [i, setI] = useState(0);
    useEffect(() => { setI(0); kv.get<boolean>(key).then((seen) => setShow(!seen)); }, [key]);
    if (!show) return null;
    const cards = CARDS[kind], [icon, title, body] = cards[i], last = i === cards.length - 1;
    const done = () => { setShow(false); kv.set(key, true); };
    return (
        <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, padding: 20 }]} accessibilityViewIsModal>
            <Pressable onPress={done} accessibilityRole="button" accessibilityLabel="Skip tour" style={{ alignSelf: 'flex-end', minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' }}>
                <Text style={{ color: C.mute, fontWeight: '700', fontSize: fs(14) }}>Skip</Text>
            </Pressable>
            <View style={{ flex: 1, justifyContent: 'center', gap: 22, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
                <View style={{ height: 220, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundImage: 'linear-gradient(160deg, #e8f0ec, #fdf3df)' } as any}>
                    <Text style={{ fontSize: 72 }}>{icon}</Text>
                </View>
                <View style={{ gap: 8, alignItems: 'center' }}>
                    <Text style={{ fontSize: fs(22), fontWeight: '800', color: C.ink, textAlign: 'center' }} accessibilityRole="header">{title}</Text>
                    <Text style={{ fontSize: fs(15), color: C.mute, textAlign: 'center', lineHeight: fs(22) }}>{body}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }} accessible accessibilityLabel={`${i + 1} of ${cards.length}`}>
                    {cards.map((_, k) => <View key={k} style={{ width: k === i ? 22 : 7, height: 7, borderRadius: 4, backgroundColor: k === i ? C.brand : C.line }} />)}
                </View>
            </View>
            <View style={{ maxWidth: 440, width: '100%', alignSelf: 'center', gap: 8 }}>
                <Btn title={last ? 'Get started' : 'Next'} onPress={() => (last ? done() : setI(i + 1))} />
                {i > 0 && <Btn title="Back" kind="ghost" onPress={() => setI(i - 1)} />}
            </View>
        </SafeAreaView>
    );
}
