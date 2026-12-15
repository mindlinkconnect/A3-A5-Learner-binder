import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { gql, session } from './api';
import { secret, kv } from './storage';
import { DEVICE, confirmWiped, mustWipe, registerDevice, thisDevice } from './device';

const TOKEN = 'binder.token', USER = 'binder.user', KIND = 'binder.kind', HOME = 'binder.homeKind', SERVER = 'binder.server', KID = 'binder.kidToken';
const WIPE_CHECK_MS = 5 * 60_000;
/** Which side of the app the account opens: the Binder (staff) or the family app (guardians). */
export type Kind = 'staff' | 'family';
type Auth = {
    /** home: the app the account's own role opens; kind: the one in use (#36, a staff member who is also a parent). */
    ready: boolean; signedIn: boolean; kind: Kind | null; home: Kind | null; switchTo: (k: Kind) => Promise<void>; kid: string | null; server: string; notice: string | null;
    setServer: (s: string) => void; finish: (token: string) => Promise<void>; signOut: () => Promise<void>;
    startKid: (kidToken: string) => Promise<void>; endKid: (notice?: string) => Promise<void>;
};
const Ctx = createContext<Auth>(null as any);
export const useAuth = () => useContext(Ctx);

/** A server address built into the app (EXPO_PUBLIC_API_URL in .env or eas.json): the app then never asks for one. */
export const FIXED_SERVER = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || null;

export function AuthProvider({ children }: { children: ReactNode }) {
    const [ready, setReady] = useState(false);
    const [signedIn, setSignedIn] = useState(false);
    const [kind, setKind] = useState<Kind | null>(null);
    const [home, setHome] = useState<Kind | null>(null);
    const [kid, setKid] = useState<string | null>(null);
    const [server, setServerState] = useState('');
    const [notice, setNotice] = useState<string | null>(null);
    const setServer = (s: string) => { const v = FIXED_SERVER ?? s.trim().replace(/\/+$/, ''); session.server = v; setServerState(v); kv.set(SERVER, v); };
    const forget = async () => { session.token = null; await secret.del(TOKEN); setSignedIn(false); };
    /** #60 The school wiped this device: every user's drafts, queue and caches, every token, and the device itself. */
    const wipe = async () => {
        const dev = await thisDevice();
        const addr = session.server;
        if (session.token) await gql('mutation { logout }').catch(() => {});
        await AsyncStorage.clear();
        for (const k of [TOKEN, USER, KIND, HOME, KID, DEVICE]) await secret.del(k);
        session.token = null; session.userId = null;
        await confirmWiped(dev);
        setServer(addr);
        setKid(null); setKind(null); setSignedIn(false);
        setNotice('This tablet was wiped by the school. Everything kept on it was removed.');
    };
    /** Signing out on purpose wipes this user's drafts, queue and cached class lists from the tablet. */
    const signOut = async () => {
        gql('mutation { logout }').catch(() => {});
        if (session.userId) await kv.clearPrefix(`binder.u.${session.userId}.`);
        session.userId = null; await secret.del(USER); await secret.del(KIND); await secret.del(HOME);
        setNotice(null); await forget();
    };
    const finish = async (token: string) => {
        session.token = token;
        const { me, myGroupDomain } = await gql('{ me { id } myGroupDomain }');
        const k: Kind | null = myGroupDomain === 'family' ? 'family' : myGroupDomain === 'binder' ? 'staff' : null;
        if (!k) {
            await gql('mutation { logout }').catch(() => {});
            session.token = null;
            throw new Error("This account isn't set up for the Education Binder. Use the web app, or ask the school office.");
        }
        if (await registerDevice().catch(() => false)) return wipe();
        session.userId = me.id;
        await secret.set(TOKEN, token); await secret.set(USER, me.id); await secret.set(KIND, k); await secret.set(HOME, k);
        // The language chosen on the account (on the web or another phone) comes to this one; the phone has English and Filipino.
        await gql('{ me { language } }').then(({ me }) => { if (me?.language === 'en' || me?.language === 'fil') return kv.set('family.lang', me.language); }).catch(() => {});
        setKind(k); setHome(k); setNotice(null); setSignedIn(true);
    };
    /** #36 The server logs the switch and refuses the family app without a child linked; it grants nothing itself. */
    const switchTo = async (k: Kind) => {
        await gql('mutation($t:String!){ switchBinderRole(to:$t) }', { t: k });
        await secret.set(KIND, k); setKind(k);
    };
    /**
     * Kid mode (#41): the staff session leaves the tablet (server and device), so a child can reach nothing but Kid
     * mode. The teacher's drafts and waiting entries stay on the tablet and send after they sign in again.
     */
    const startKid = async (kidToken: string) => {
        await secret.set(KID, kidToken);
        await gql('mutation { logout }').catch(() => {});
        await forget();
        setKid(kidToken);
    };
    const endKid = async (n?: string) => { await secret.del(KID); setKid(null); setNotice(n ?? null); };
    useEffect(() => {
        // #93 Session ended: the user's drafts and queue stay, and send after they sign in again.
        session.onSignedOut = () => { setNotice('Your session ended. Sign in again: nothing you logged is lost.'); forget(); };
        const check = () => mustWipe().then((w) => { if (w) return wipe(); });
        (async () => {
            session.server = FIXED_SERVER ?? (await kv.get<string>(SERVER)) ?? 'http://localhost:4000';
            setServerState(session.server);
            setKid(await secret.get(KID));
            session.token = await secret.get(TOKEN);
            session.userId = await secret.get(USER);
            const k = (await secret.get(KIND)) as Kind | null;
            setKind(k);
            setHome(((await secret.get(HOME)) as Kind | null) ?? k);
            setSignedIn(!!session.token && !!session.userId && !!k);
            setReady(true);
            check();
        })();
        const timer = setInterval(check, WIPE_CHECK_MS);
        const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
        return () => { clearInterval(timer); sub.remove(); };
    }, []);
    return <Ctx.Provider value={{ ready, signedIn, kind, home, switchTo, kid, server, notice, setServer, finish, signOut, startKid, endKid }}>{children}</Ctx.Provider>;
}
