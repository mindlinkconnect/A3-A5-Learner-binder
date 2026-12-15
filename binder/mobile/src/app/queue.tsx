// #19: what's waiting on this tablet, and what the server didn't accept (with its reason).
import { ScrollView, Text, View } from 'react-native';
import { discard, flush, useQueue } from '../lib/queue';
import { Btn, s } from '../lib/ui';
import { C } from '../lib/theme';

export default function Queue() {
    const q = useQueue();
    return (
        <ScrollView contentContainerStyle={s.screen}>
            {q.length === 0 ? <Text style={s.mute}>Everything is sent.</Text> : q.map((x) => (
                <View key={x.client_id} style={[s.card, x.error ? { borderColor: C.beg } : null]}>
                    <Text style={s.h2}>{x.name}</Text>
                    <Text style={s.mute}>Logged {new Date(x.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}{x.kind === 'cycle' ? ` · work cycle · ${x.input.work}` : x.input.subject ? ` · ${x.input.subject}` : ''}</Text>
                    {x.error ? <><Text style={{ color: C.beg }}>Not accepted: {x.error}</Text><Btn title="Discard" kind="ghost" onPress={() => discard(x.client_id)} /></> : <Text style={s.mute}>⏳ Waiting for a connection</Text>}
                </View>
            ))}
            {q.some((x) => !x.error) && <Btn title="Send now" onPress={() => flush().catch(() => {})} />}
        </ScrollView>
    );
}
