// #34 Sign up by invite: a family or staff invite, opened from the emailed link (or its code). The server's public
// preview shows what it's for, then accepting makes the account (or links an existing one). The code went only to that
// inbox, so it proves the email; the password is checked like any other. Same calls as the web's invite pages.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { gql } from '../lib/api';
import { Btn, ErrorText, Field, Input, s } from '../lib/ui';
import { C } from '../lib/theme';
import { Check } from './family';
import { parseInvite } from '../lib/invite';

type Kind = 'family' | 'staff';
type Preview = { company_name: string; email: string; has_account: boolean; child_first_name?: string; invited_by?: string | null; name?: string; kind?: string; class_name?: string | null; needs_two_fa?: boolean };
// The server's invite kinds (backend binder/staff.ts KIND).
const ROLE: Record<string, string> = { homeroom: 'a teacher', guidance: 'a guidance counselor', safeguarding_lead: 'the safeguarding lead', hr: 'HR', admin: 'an administrator' };

export function JoinInvite({ onCancel, onJoined }: { onCancel: () => void; onJoined: (k: Kind, email: string, password: string | null) => void }) {
    const [link, setLink] = useState('');
    const [inv, setInv] = useState<{ kind: Kind; code: string; p: Preview } | null>(null);
    const [first, setFirst] = useState('');
    const [last, setLast] = useState('');
    const [pass, setPass] = useState('');
    const [agree, setAgree] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async (f: () => Promise<void>) => { setBusy(true); setError(null); try { await f(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
    // A bare code could be either kind: the family invite is tried first, then the staff one.
    const look = () => run(async () => {
        const { code, kind } = parseInvite(link);
        if (!code) throw new Error('Paste the link from your invitation email.');
        const tries: Kind[] = kind ? [kind] : ['family', 'staff'];
        let last: unknown;
        for (const k of tries) {
            try {
                const d = await gql(k === 'family' ? 'query($c:String!){ binderInvitePreview(code:$c) }' : 'query($c:String!){ binderStaffInvitePreview(code:$c) }', { c: code });
                const p: Preview = k === 'family' ? d.binderInvitePreview : d.binderStaffInvitePreview;
                if (k === 'staff' && p.name) { const [f, ...r] = p.name.split(/\s+/); setFirst(f); setLast(r.join(' ')); }
                return setInv({ kind: k, code, p });
            } catch (e) { last = e; }
        }
        throw last;
    });
    const accept = () => run(async () => {
        const { kind, code, p } = inv!;
        if (!p.has_account && (!first.trim() || (kind === 'family' && !last.trim()) || !pass)) throw new Error('Enter your name and choose a password.');
        const input = { agree, ...(p.has_account ? {} : { first_name: first.trim(), last_name: last.trim() || null, password: pass }) };
        await gql(kind === 'family' ? 'mutation($c:String!,$i:JSON!){ acceptBinderInvite(code:$c, input:$i) }' : 'mutation($c:String!,$i:JSON!){ acceptBinderStaffInvite(code:$c, input:$i) }', { c: code, i: input });
        onJoined(kind, p.email, p.has_account ? null : pass);
    });
    const p = inv?.p;
    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
            <ScrollView contentContainerStyle={[s.screen, { justifyContent: 'center', maxWidth: 440, width: '100%', alignSelf: 'center' }]} keyboardShouldPersistTaps="handled">
                <Text style={s.h1} accessibilityRole="header">Join with invite</Text>
                <ErrorText message={error} />
                {!inv || !p ? (
                    <View style={s.card}>
                        <Text style={s.mute}>Open the invitation email from your school and copy the link (or its code) here.</Text>
                        <Field label="Invite link or code"><Input value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Invite link or code" /></Field>
                        <Btn title="Continue" onPress={look} busy={busy} disabled={!link.trim()} />
                        <Btn title="Back" kind="ghost" onPress={onCancel} />
                    </View>
                ) : (
                    <View style={s.card}>
                        <Text style={s.h2}>{p.company_name}</Text>
                        <Text style={s.body}>{inv.kind === 'family'
                            ? `${p.invited_by ? `${p.invited_by} invited you` : 'You are invited'} to follow ${p.child_first_name}'s learning: stories from class, reports and forms.`
                            : `You are invited to the Binder as ${ROLE[p.kind ?? ''] ?? 'staff'}${p.class_name ? ` for ${p.class_name}` : ''}.`}</Text>
                        <Text style={s.mute}>For {p.email}</Text>
                        {p.has_account ? <Text style={s.body}>You already have an account with this email. Accept, then sign in with your usual password.</Text> : (
                            <>
                                <Field label="First name"><Input value={first} onChangeText={setFirst} autoComplete="given-name" accessibilityLabel="First name" /></Field>
                                <Field label={inv.kind === 'family' ? 'Last name' : 'Last name (optional)'}><Input value={last} onChangeText={setLast} autoComplete="family-name" accessibilityLabel="Last name" /></Field>
                                <Field label="Choose a password"><Input value={pass} onChangeText={setPass} secureTextEntry autoComplete="new-password" accessibilityLabel="Choose a password" /></Field>
                            </>
                        )}
                        {p.needs_two_fa && <Text style={s.mute}>This role needs 2-step sign-in. You'll set it up after you sign in.</Text>}
                        <Check on={agree} onPress={() => setAgree(!agree)} label="I agree to the school's terms of use and privacy notice" />
                        <Btn title="Accept invitation" onPress={accept} busy={busy} disabled={!agree} />
                        <Btn title="Use a different invite" kind="ghost" onPress={() => { setInv(null); setError(null); }} />
                    </View>
                )}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
