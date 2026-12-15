// #60 Wipe a lost tablet: your own devices, or (administrators) the school's. A wipe signs the device out at once and
// erases what it keeps the next time it connects.
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { gql } from '../lib/api';
import { thisDevice } from '../lib/device';
import { Btn, Empty, ErrorText, LoadError, Loading, s } from '../lib/ui';
import { C } from '../lib/theme';

type Row = { id: string; name: string; platform: string; user: string | null; mine: boolean; last_seen_at: string; push: boolean; wipe_requested_at: string | null; wiped_at: string | null };
const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Devices() {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [here, setHere] = useState<string | null>(null);
    const [asking, setAsking] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const load = useCallback(async () => {
        setBusy(true);
        try { setRows((await gql('{ binderDevices }')).binderDevices); setError(null); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }, []);
    useEffect(() => { load(); thisDevice().then((d) => setHere(d?.id ?? null)); }, [load]);
    const wipe = async (id: string) => {
        try { await gql('mutation($id:ID!){ wipeBinderDevice(id:$id) }', { id }); setAsking(null); load(); } catch (e) { setError((e as Error).message); }
    };
    return (
        <ScrollView contentContainerStyle={s.screen} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
            <Text style={s.mute}>Lost a tablet? Wipe it here. It's signed out at once, and everything it keeps (drafts, entries waiting to send, class lists) is erased the next time it connects.</Text>
            <ErrorText message={rows ? error : null} />
            {!rows ? (error ? <LoadError message={error} what="your devices" onRetry={load} /> : <Loading />) : rows.length === 0 ? <View style={s.card}><Empty icon="📱" title="No devices yet" hint="Phones and tablets you sign in on appear here." /></View> : rows.map((d) => (
                <View key={d.id} style={[s.card, d.wipe_requested_at ? { borderColor: C.beg } : null]}>
                    <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
                        <Text style={s.h2}>{d.name}{d.id === here ? ' · this device' : ''}</Text>
                        <Text style={s.mute}>{d.platform}{d.push ? ' · notifications on' : ''}</Text>
                    </View>
                    <Text style={s.mute}>{d.user ? `Last signed in: ${d.user}` : 'Nobody signed in'} · seen {when(d.last_seen_at)}</Text>
                    {d.wiped_at ? <Text style={{ color: C.pro }}>Wiped {when(d.wiped_at)}</Text>
                        : d.wipe_requested_at ? <Text style={{ color: C.beg }}>Wipe asked {when(d.wipe_requested_at)} · signed out; erases when it next connects</Text>
                        : asking === d.id ? (
                            <View style={{ gap: 8 }}>
                                <Text style={s.body}>Wipe {d.name}? It's signed out now and erased when it next connects. Entries it hasn't sent are lost.</Text>
                                <View style={s.row}><Btn title="Cancel" kind="ghost" onPress={() => setAsking(null)} /><Btn title="Wipe it" kind="danger" onPress={() => wipe(d.id)} /></View>
                            </View>
                        ) : <Btn title="Wipe this device" kind="ghost" onPress={() => setAsking(d.id)} />}
                </View>
            ))}
        </ScrollView>
    );
}
