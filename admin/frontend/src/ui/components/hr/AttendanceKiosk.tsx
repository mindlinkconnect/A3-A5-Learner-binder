// The attendance kiosk (/kiosk, and the POS's Clock in/out): a tablet or till paired with a clock device from
// HR → Clock devices. Staff clock in and out by tapping a card (a USB reader types its number; Android phones read NFC
// tags), with their face, or with their employee number and PIN. Each punch takes a snapshot when there is a camera.
// Face patterns stay on this kiosk; the server only holds a reference to each. Punches made offline wait in a queue.
// HR signed in on this browser can enroll faces, cards and PINs here. Backend: modules/hr/kiosk.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { CreditCard, Delete, KeyRound, Loader2, LogOut, ScanFace, UserPlus, Wifi, WifiOff, X } from 'lucide-react';
import { apiUrl } from '../../lib/shop-network';
import { gql } from '../erp/_shared';
import {
    CardWedge, bestMatch, deviceKey, enqueue, faceTemplates, keyFromHash, newIdempotencyKey, pruneFaces, queued, saveFaceTemplates, setDeviceKey, setQueue,
    type FaceTemplate,
} from '../../lib/kiosk';

const API = apiUrl();
const MODELS = '/vendor/face-api/models';
// A variable, so the bundler leaves the import to the browser
const FACE_API_URL = '/vendor/face-api/face-api.esm.js';
type Info = {
    device: { id: string; name: string; location: string | null; cap_nfc: boolean; cap_face: boolean; cap_pin: boolean };
    company: string; time_zone: string; faces: { credential_id: string; ref: string | null; employee_id: string; name: string }[];
};
type Result = { ok: boolean; title: string; sub?: string };
type Punch = { method: 'nfc' | 'pin' | 'face'; nfc_uid?: string; employee_no?: string; pin?: string; employee_id?: string; match_score?: number };

// face-api ships as a browser module in public/vendor (no build step); loaded only on kiosks that use faces
let faceApi: Promise<any> | null = null;
function loadFaceApi() {
    faceApi ??= import(/* @vite-ignore */ FACE_API_URL).then(async (f) => {
        await Promise.all([f.nets.tinyFaceDetector.loadFromUri(MODELS), f.nets.faceLandmark68TinyNet.loadFromUri(MODELS), f.nets.faceRecognitionNet.loadFromUri(MODELS)]);
        return f;
    });
    return faceApi;
}
async function describeFace(f: any, video: HTMLVideoElement): Promise<Float32Array | null> {
    if (!video.videoWidth) return null;
    const r = await f.detectSingleFace(video, new f.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks(true).withFaceDescriptor();
    return r?.descriptor ?? null;
}
function snapshot(video: HTMLVideoElement | null): string | undefined {
    if (!video?.videoWidth) return undefined;
    const c = document.createElement('canvas');
    c.width = 320; c.height = Math.round((320 * video.videoHeight) / video.videoWidth);
    c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
}

export function AttendanceKiosk({ embedded = false, onClose }: { embedded?: boolean; onClose?: () => void }) {
    const [key, setKey] = useState<string | null>(null);
    const [info, setInfo] = useState<Info | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [now, setNow] = useState(new Date());
    const [result, setResult] = useState<Result | null>(null);
    const [busy, setBusy] = useState(false);
    const [pinOpen, setPinOpen] = useState(false);
    const [enrollOpen, setEnrollOpen] = useState(false);
    const [waiting, setWaiting] = useState(0);
    const [online, setOnline] = useState(true);
    const [camera, setCamera] = useState<'off' | 'starting' | 'on' | 'denied'>('off');
    const [faceReady, setFaceReady] = useState(false);
    const [faces, setFaces] = useState<FaceTemplate[]>([]);
    const video = useRef<HTMLVideoElement>(null);
    const capture = useRef<((uid: string) => void) | null>(null);
    const recent = useRef(new Map<string, number>());
    const lastSeen = useRef<string | null>(null);
    const busyRef = useRef(false);

    // Pairing: a link with #key=… (from HR → Clock devices), else the key this browser already has
    useEffect(() => {
        // On the till the search box keeps the focus, and a card reader's typing would land in it
        if (embedded) (document.activeElement as HTMLElement | null)?.blur?.();
        const fromLink = keyFromHash(window.location.hash);
        if (fromLink) { setDeviceKey(fromLink); history.replaceState(null, '', window.location.pathname); }
        setKey(deviceKey());
        setWaiting(queued().length);
        setOnline(navigator.onLine);
        const t = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    const loadInfo = useCallback(async (k: string) => {
        try {
            const r = await fetch(`${API}/kiosk/info`, { headers: { Authorization: `Bearer ${k}` } });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error);
            setInfo(d); setErr(null);
            const kept = pruneFaces(faceTemplates(), d.faces);
            saveFaceTemplates(kept); setFaces(kept);
        } catch (e: any) {
            // Offline: keep the last known setup so card and PIN punches still queue
            if (e instanceof TypeError) { setOnline(false); return; }
            setErr(e.message || 'This kiosk could not be set up');
        }
    }, []);
    useEffect(() => { if (key) loadInfo(key); }, [key, loadInfo]);
    useEffect(() => { if (!key) return; const t = setInterval(() => loadInfo(key), 5 * 60_000); return () => clearInterval(t); }, [key, loadInfo]);

    // The camera: for faces, and for a snapshot with every punch
    useEffect(() => {
        if (!info || !navigator.mediaDevices?.getUserMedia) return;
        let stream: MediaStream | null = null;
        setCamera('starting');
        navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false })
            .then((s) => { stream = s; if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); } setCamera('on'); })
            .catch(() => setCamera('denied'));
        if (info.device.cap_face) loadFaceApi().then(() => setFaceReady(true)).catch(() => setFaceReady(false));
        return () => stream?.getTracks().forEach((t) => t.stop());
    }, [info]);

    const show = (r: Result) => { setResult(r); window.setTimeout(() => setResult((x) => (x === r ? null : x)), 4000); };

    const send = async (body: Record<string, unknown>) => {
        const r = await fetch(`${API}/kiosk/punch`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) { setErr(d.error ?? 'This kiosk is no longer paired'); throw new Error('unpaired'); }
        return { ok: r.ok, d };
    };

    const punch = async (p: Punch) => {
        if (!key || busyRef.current) return;
        busyRef.current = true; setBusy(true);
        const body = { ...p, captured_at: new Date().toISOString(), idempotency_key: newIdempotencyKey(), photo: snapshot(video.current) };
        try {
            const { ok, d } = await send(body);
            if (!ok) show({ ok: false, title: d.error ?? 'Not clocked', sub: 'Try again, or ask a manager' });
            else if (!d.accepted) show({ ok: false, title: d.message ?? 'Not recognized', sub: p.method === 'face' ? 'Use your card or PIN' : 'Ask a manager to check your card or PIN' });
            else {
                const at = new Date(d.at ?? Date.now()).toLocaleTimeString([], { timeZone: info?.time_zone, hour: 'numeric', minute: '2-digit' });
                show({ ok: true, title: `${d.direction === 'in' ? 'Welcome' : 'Goodbye'}, ${d.name}`, sub: `Clocked ${d.direction === 'in' ? 'in' : 'out'} at ${at}` });
            }
            setOnline(true);
        } catch (e: any) {
            if (e.message !== 'unpaired') {
                // No network: keep it with its own time and key; it goes out when the connection is back
                enqueue(body); setWaiting(queued().length); setOnline(false);
                show({ ok: true, title: 'Saved', sub: 'No connection right now: your clock-in is kept here and sent automatically' });
            }
        } finally { busyRef.current = false; setBusy(false); }
    };

    // Sends what was kept offline, oldest first, until one fails to go
    const flush = useCallback(async () => {
        if (!key) return;
        let q = queued();
        while (q.length) {
            try { await send(q[0].body); } catch { return; }
            q = q.slice(1); setQueue(q); setWaiting(q.length); setOnline(true);
        }
    }, [key]);
    useEffect(() => {
        const on = () => { setOnline(true); flush(); };
        const off = () => setOnline(false);
        window.addEventListener('online', on); window.addEventListener('offline', off);
        const t = setInterval(flush, 20_000);
        flush();
        return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
    }, [flush]);

    // Card readers: a USB reader types the number then Enter, much faster than a person
    useEffect(() => {
        if (!info) return;
        const wedge = new CardWedge();
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            if (!capture.current && (pinOpen || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
            const card = wedge.key(e.key, e.timeStamp || performance.now());
            if (!card) return;
            e.preventDefault();
            if (capture.current) return capture.current(card);
            if (!info.device.cap_nfc) return show({ ok: false, title: 'Cards are not used on this kiosk' });
            const last = recent.current.get(`c:${card}`) ?? 0;
            if (Date.now() - last < 10_000) return;
            recent.current.set(`c:${card}`, Date.now());
            punch({ method: 'nfc', nfc_uid: card });
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    // Faces: look for an enrolled face about twice a second; the same person in two frames in a row clocks
    useEffect(() => {
        if (!faceReady || !faces.length || camera !== 'on' || enrollOpen || pinOpen) return;
        let stop = false;
        const tick = async () => {
            if (stop) return;
            try {
                if (!busyRef.current && video.current) {
                    const f = await loadFaceApi();
                    const d = await describeFace(f, video.current);
                    const m = d && bestMatch(d, faces);
                    const id = m ? m.template.employee_id : null;
                    if (id && id === lastSeen.current && Date.now() - (recent.current.get(`f:${id}`) ?? 0) > 60_000) {
                        recent.current.set(`f:${id}`, Date.now());
                        lastSeen.current = null;
                        await punch({ method: 'face', employee_id: id, match_score: Math.round(m!.score * 1000) / 1000 });
                    } else lastSeen.current = id;
                }
            } catch { /* a frame that failed: try the next */ }
            if (!stop) window.setTimeout(tick, 500);
        };
        tick();
        return () => { stop = true; };
    }, [faceReady, faces, camera, enrollOpen, pinOpen]);

    // Android phones and tablets read NFC cards and tags themselves (Chrome's Web NFC); it needs a tap to start
    const canWebNfc = typeof window !== 'undefined' && 'NDEFReader' in window;
    const startWebNfc = async () => {
        try {
            const reader = new (window as any).NDEFReader();
            await reader.scan();
            reader.onreading = (e: any) => { const uid = String(e.serialNumber ?? '').replace(/:/g, ''); if (uid) capture.current ? capture.current(uid) : punch({ method: 'nfc', nfc_uid: uid }); };
            show({ ok: true, title: 'Phone NFC is on', sub: 'Tap a card on the back of this device' });
        } catch (e: any) { show({ ok: false, title: 'NFC could not start', sub: e.message }); }
    };

    if (!key || err) return <Pair embedded={embedded} error={err} onClose={onClose} onPair={(k) => { setDeviceKey(k); setErr(null); setKey(k); }} onUnpair={() => { setDeviceKey(null); setKey(null); setInfo(null); setErr(null); }} paired={!!key} />;
    if (!info) return <div className={`${embedded ? 'h-full' : 'min-h-screen'} grid place-items-center`}><Loader2 className="size-8 animate-spin text-primary" /></div>;

    const tz = info.time_zone;
    const ways = [info.device.cap_nfc && 'tap your card', info.device.cap_face && faces.length && 'look at the camera', info.device.cap_pin && 'use your PIN'].filter(Boolean) as string[];
    return (
        <div className={`${embedded ? 'h-full' : 'min-h-screen'} flex flex-col bg-background text-foreground`}>
            <header className="flex items-center justify-between px-6 py-4 border-b border-border">
                <div>
                    <p className="text-sm font-semibold">{info.company}</p>
                    <p className="text-xs text-muted-foreground">{info.device.name}{info.device.location ? ` · ${info.device.location}` : ''}</p>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {waiting > 0 && <span className="rounded-full bg-warning/15 text-warning px-2 py-0.5">{waiting} waiting to send</span>}
                    <span className="flex items-center gap-1">{online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5 text-warning" />}{online ? 'Online' : 'Offline'}</span>
                    {onClose && <button onClick={onClose} className="p-1.5 rounded-md hover:bg-muted" aria-label="Close"><X className="size-4" /></button>}
                </div>
            </header>
            <main className="flex-1 grid md:grid-cols-2 gap-6 p-6 items-center">
                <div className="text-center md:text-left space-y-2">
                    <p className="text-6xl font-semibold tabular-nums" aria-live="off">{now.toLocaleTimeString([], { timeZone: tz, hour: 'numeric', minute: '2-digit' })}</p>
                    <p className="text-lg text-muted-foreground">{now.toLocaleDateString([], { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' })}</p>
                    <p className="pt-4 text-xl">To clock in or out, {ways.length ? ways.join(', or ') : 'ask HR to set up this kiosk'}.</p>
                    <div className="flex flex-wrap gap-2 pt-4 justify-center md:justify-start">
                        {info.device.cap_pin && <button onClick={() => setPinOpen(true)} className="flex items-center gap-2 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-base"><KeyRound className="size-5" /> Use PIN</button>}
                        {info.device.cap_nfc && canWebNfc && <button onClick={startWebNfc} className="flex items-center gap-2 px-5 py-3 rounded-lg border border-border text-base"><CreditCard className="size-5" /> Phone NFC</button>}
                    </div>
                </div>
                <div className="relative mx-auto w-full max-w-md aspect-[4/3] rounded-2xl overflow-hidden bg-muted grid place-items-center">
                    <video ref={video} muted playsInline className={`absolute inset-0 size-full object-cover -scale-x-100 ${camera === 'on' ? '' : 'hidden'}`} />
                    {camera !== 'on' && <p className="text-sm text-muted-foreground px-6 text-center">{camera === 'denied' ? 'No camera: clock in with your card or PIN.' : 'Starting the camera…'}</p>}
                    {camera === 'on' && info.device.cap_face && (
                        <p className="absolute bottom-2 inset-x-0 text-center text-xs text-white drop-shadow">
                            <ScanFace className="inline size-3.5 mr-1" />{!faceReady ? 'Loading face recognition…' : faces.length ? 'Look at the camera' : 'No faces enrolled on this kiosk yet'}
                        </p>
                    )}
                </div>
            </main>
            {result && (
                <div role="status" className={`mx-6 mb-6 rounded-xl px-6 py-5 text-center ${result.ok ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'}`}>
                    <p className="text-2xl font-semibold">{result.title}</p>
                    {result.sub && <p className="text-base mt-1 text-foreground">{result.sub}</p>}
                </div>
            )}
            {busy && !result && <div className="mx-6 mb-6 flex justify-center"><Loader2 className="size-6 animate-spin text-primary" /></div>}
            <footer className="flex items-center justify-between px-6 py-3 border-t border-border text-xs text-muted-foreground">
                <span>Your photo is taken with each clock-in for HR's records.</span>
                <button onClick={() => setEnrollOpen(true)} className="flex items-center gap-1 hover:text-foreground"><UserPlus className="size-3.5" /> HR: enroll staff</button>
            </footer>
            {pinOpen && <PinPad onCancel={() => setPinOpen(false)} onSubmit={(no, pin) => { setPinOpen(false); punch({ method: 'pin', employee_no: no, pin }); }} />}
            {enrollOpen && <Enroll info={info} video={video} faceReady={faceReady} capture={capture} onClose={() => { capture.current = null; setEnrollOpen(false); loadInfo(key); }}
                onFace={(t) => { const next = [...faceTemplates().filter((x) => x.employee_id !== t.employee_id), t]; saveFaceTemplates(next); setFaces(next); }} />}
        </div>
    );
}

function Pair({ embedded, error, paired, onPair, onUnpair, onClose }: { embedded: boolean; error: string | null; paired: boolean; onPair: (k: string) => void; onUnpair: () => void; onClose?: () => void }) {
    const [k, setK] = useState('');
    return (
        <div className={`${embedded ? 'h-full' : 'min-h-screen'} grid place-items-center bg-background text-foreground p-6`}>
            <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6">
                <div className="flex items-start justify-between">
                    <h1 className="text-lg font-semibold">Set up this attendance kiosk</h1>
                    {onClose && <button onClick={onClose} className="p-1 rounded-md hover:bg-muted" aria-label="Close"><X className="size-4" /></button>}
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <p className="text-sm text-muted-foreground">In HR → Attendance → Clock devices, register this kiosk (or rotate its key) and open its kiosk link here, or paste the device key below. The key stays on this {embedded ? 'till' : 'device'}.</p>
                <form onSubmit={(e) => { e.preventDefault(); if (k.trim()) onPair(k.trim()); }} className="space-y-3">
                    <label className="block text-xs text-muted-foreground" htmlFor="kiosk-key">Device key</label>
                    <input id="kiosk-key" value={k} onChange={(e) => setK(e.target.value)} autoComplete="off" spellCheck={false} placeholder="wk_dev_…"
                        className="w-full px-3 py-2 text-sm font-mono bg-background border border-border rounded-md" />
                    <div className="flex gap-2">
                        <button type="submit" className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm">Pair this kiosk</button>
                        {paired && <button type="button" onClick={onUnpair} className="px-4 py-2 rounded-md border border-border text-sm">Forget the old key</button>}
                    </div>
                </form>
            </div>
        </div>
    );
}

function PinPad({ onSubmit, onCancel }: { onSubmit: (no: string, pin: string) => void; onCancel: () => void }) {
    const [no, setNo] = useState('');
    const [pin, setPin] = useState('');
    const [step, setStep] = useState<'no' | 'pin'>('no');
    const set = step === 'no' ? setNo : setPin;
    const next = () => { if (step === 'no' && no.trim()) setStep('pin'); else if (step === 'pin' && pin.length >= 4) onSubmit(no.trim(), pin); };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCancel();
            else if (e.key === 'Enter') next();
            else if (e.key === 'Backspace') set((v) => v.slice(0, -1));
            else if (/^[0-9A-Za-z-]$/.test(e.key) && (step === 'no' || /\d/.test(e.key))) set((v) => (v + e.key).slice(0, 20));
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    return (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Clock in with a PIN">
            <div className="w-full max-w-xs rounded-2xl bg-card text-foreground p-5 space-y-4">
                <div className="flex items-center justify-between">
                    <p className="font-semibold">{step === 'no' ? 'Your employee number' : 'Your PIN'}</p>
                    <button onClick={onCancel} className="p-1 rounded-md hover:bg-muted" aria-label="Cancel"><X className="size-4" /></button>
                </div>
                <p aria-live="polite" className="h-12 rounded-lg border border-border grid place-items-center text-2xl font-mono tracking-widest">
                    {step === 'no' ? (no || <span className="text-sm text-muted-foreground tracking-normal">e.g. E-001</span>) : '•'.repeat(pin.length) || <span className="text-sm text-muted-foreground tracking-normal">4 to 8 digits</span>}
                </p>
                {step === 'no' && <p className="text-xs text-muted-foreground">Type it, or use the keypad for the digits.</p>}
                <div className="grid grid-cols-3 gap-2">
                    {keys.map((k) => (
                        <button key={k} onClick={() => (k === 'del' ? set((v) => v.slice(0, -1)) : k === 'ok' ? next() : set((v) => (v + k).slice(0, 20)))}
                            aria-label={k === 'del' ? 'Delete' : k === 'ok' ? (step === 'no' ? 'Next' : 'Clock') : k}
                            disabled={k === 'ok' && !(step === 'no' ? no.trim() : pin.length >= 4)}
                            className={`h-14 rounded-xl text-xl ${k === 'ok' ? 'bg-primary text-primary-foreground text-base disabled:opacity-40' : 'bg-muted hover:bg-muted/70'}`}>
                            {k === 'del' ? <Delete className="size-5 mx-auto" /> : k === 'ok' ? (step === 'no' ? 'Next' : 'Clock') : k}
                        </button>
                    ))}
                </div>
                {step === 'pin' && <button onClick={() => { setStep('no'); setPin(''); }} className="text-xs text-muted-foreground underline">Not {no}? Change the employee number</button>}
            </div>
        </div>
    );
}

type Emp = { id: string; employee_no: string; full_name: string };
function Enroll({ info, video, faceReady, capture, onClose, onFace }: {
    info: Info; video: React.RefObject<HTMLVideoElement>; faceReady: boolean; capture: React.MutableRefObject<((uid: string) => void) | null>;
    onClose: () => void; onFace: (t: FaceTemplate) => void;
}) {
    const [state, setState] = useState<'checking' | 'signed-out' | 'not-allowed' | 'ready'>('checking');
    const [emps, setEmps] = useState<Emp[]>([]);
    const [q, setQ] = useState('');
    const [emp, setEmp] = useState<Emp | null>(null);
    const [method, setMethod] = useState<'face' | 'nfc' | 'pin'>(info.device.cap_face ? 'face' : info.device.cap_nfc ? 'nfc' : 'pin');
    const [consent, setConsent] = useState(false);
    const [pin, setPin] = useState(''); const [pin2, setPin2] = useState('');
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [working, setWorking] = useState(false);

    useEffect(() => {
        gql(`{ me { id permission { hierarchy_rank } } hrEmployees(status: "active") { id employee_no full_name } }`)
            .then((d) => { if (Number(d.me?.permission?.hierarchy_rank ?? 0) < 70) return setState('not-allowed'); setEmps(d.hrEmployees ?? []); setState('ready'); })
            .catch((e) => setState(/sign|auth|log/i.test(e.message) ? 'signed-out' : 'not-allowed'));
    }, []);
    // Cards: the next card tapped belongs to the chosen employee
    useEffect(() => {
        capture.current = method === 'nfc' && emp ? (uid) => enroll({ method: 'nfc', nfc_uid: uid }) : null;
        return () => { capture.current = null; };
    });
    const enroll = async (vars: Record<string, unknown>) => {
        if (!emp) return;
        setWorking(true); setMsg(null);
        try {
            await gql(`mutation($e:ID!,$m:String!,$uid:String,$ref:String,$dev:String,$lbl:String,$pin:String,$c:Boolean){ enrollCredential(employee_id:$e, method:$m, nfc_uid:$uid, external_ref:$ref, enrolled_device_id:$dev, label:$lbl, pin:$pin, consent:$c){ id } }`,
                { e: emp.id, m: vars.method, uid: vars.nfc_uid ?? null, ref: vars.external_ref ?? null, dev: vars.method === 'face' ? info.device.id : null, lbl: vars.method === 'face' ? `Kiosk: ${info.device.name}` : null, pin: vars.pin ?? null, c: vars.consent ?? null });
            setMsg({ ok: true, text: `${vars.method === 'nfc' ? 'Card' : vars.method === 'pin' ? 'PIN' : 'Face'} enrolled for ${emp.full_name}` });
            return true;
        } catch (e: any) { setMsg({ ok: false, text: e.message }); return false; } finally { setWorking(false); }
    };
    const enrollFace = async () => {
        if (!emp || !video.current) return;
        setWorking(true); setMsg({ ok: true, text: 'Hold still and look at the camera…' });
        try {
            const f = await loadFaceApi();
            const samples: number[][] = [];
            for (let tries = 0; samples.length < 3 && tries < 20; tries++) {
                const d = await describeFace(f, video.current);
                if (d) samples.push(Array.from(d));
                await new Promise((r) => setTimeout(r, 350));
            }
            if (samples.length < 3) { setWorking(false); return setMsg({ ok: false, text: 'No clear face found: move closer, face the light, and try again' }); }
            const ref = `face-${crypto.randomUUID()}`;
            if (await enroll({ method: 'face', external_ref: ref, consent: true })) onFace({ ref, employee_id: emp.id, name: emp.full_name, samples });
        } catch (e: any) { setMsg({ ok: false, text: e.message }); setWorking(false); }
    };
    const signOut = async () => { await fetch('/api/logout', { method: 'POST' }).catch(() => {}); onClose(); };
    const list = emps.filter((e) => `${e.full_name} ${e.employee_no}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);

    return (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Enroll staff">
            <div className="w-full max-w-lg rounded-2xl bg-card text-foreground p-5 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                    <p className="font-semibold">Enroll staff on this kiosk</p>
                    <button onClick={onClose} className="p-1 rounded-md hover:bg-muted" aria-label="Close"><X className="size-4" /></button>
                </div>
                {state === 'checking' && <Loader2 className="size-5 animate-spin text-primary" />}
                {state === 'signed-out' && <p className="text-sm">Sign in as HR on this browser first, then come back to this page. <a className="text-primary underline" href={`/login?redirect=${encodeURIComponent('/kiosk')}`}>Sign in</a></p>}
                {state === 'not-allowed' && <p className="text-sm">Enrolling staff needs an HR supervisor or above. <a className="text-primary underline" href={`/login?redirect=${encodeURIComponent('/kiosk')}`}>Sign in as someone else</a></p>}
                {state === 'ready' && (
                    <>
                        <div>
                            <label className="block text-xs text-muted-foreground mb-1" htmlFor="enroll-emp">Employee</label>
                            {emp ? (
                                <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                                    <span>{emp.full_name} <span className="text-muted-foreground">· {emp.employee_no}</span></span>
                                    <button onClick={() => { setEmp(null); setMsg(null); setConsent(false); }} className="text-xs text-primary">Change</button>
                                </div>
                            ) : (
                                <>
                                    <input id="enroll-emp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or number" className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md" />
                                    <ul className="mt-1 divide-y divide-border rounded-md border border-border">
                                        {list.map((e) => <li key={e.id}><button onClick={() => setEmp(e)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted">{e.full_name} <span className="text-muted-foreground">· {e.employee_no}</span></button></li>)}
                                        {!list.length && <li className="px-3 py-2 text-xs text-muted-foreground">No active employee matches</li>}
                                    </ul>
                                </>
                            )}
                        </div>
                        {emp && (
                            <>
                                <div className="flex gap-2" role="tablist">
                                    {([['face', 'Face', ScanFace, info.device.cap_face], ['nfc', 'Card', CreditCard, info.device.cap_nfc], ['pin', 'PIN', KeyRound, info.device.cap_pin]] as const).filter((m) => m[3]).map(([m, label, Icon]) => (
                                        <button key={m} role="tab" aria-selected={method === m} onClick={() => { setMethod(m); setMsg(null); }}
                                            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-sm rounded-md border ${method === m ? 'bg-primary border-primary text-primary-foreground' : 'border-border'}`}>
                                            <Icon className="size-4" /> {label}
                                        </button>
                                    ))}
                                </div>
                                {method === 'face' && (
                                    <div className="space-y-3 text-sm">
                                        <label className="flex items-start gap-2">
                                            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
                                            <span>{emp.full_name} agrees to clock in with their face. The face pattern is kept only on this kiosk, HR can remove it at any time, and a card or PIN stays available instead.</span>
                                        </label>
                                        <button onClick={enrollFace} disabled={!consent || working || !faceReady} className="flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground disabled:opacity-50">
                                            {working ? <Loader2 className="size-4 animate-spin" /> : <ScanFace className="size-4" />} {faceReady ? 'Capture face' : 'Loading face recognition…'}
                                        </button>
                                    </div>
                                )}
                                {method === 'nfc' && <p className="text-sm">{working ? 'Saving…' : `Tap ${emp.full_name}'s card on the reader now.`}</p>}
                                {method === 'pin' && (
                                    <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (pin !== pin2) return setMsg({ ok: false, text: 'The two PINs differ' }); if (await enroll({ method: 'pin', pin })) { setPin(''); setPin2(''); } }}>
                                        <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="New PIN (4 to 8 digits)" aria-label="New PIN" className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md" />
                                        <input type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="The same PIN again" aria-label="Repeat PIN" className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md" />
                                        <button type="submit" disabled={working || pin.length < 4} className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm disabled:opacity-50">Set PIN</button>
                                        <p className="text-xs text-muted-foreground">They clock in with employee number {emp.employee_no} and this PIN. A new PIN replaces the old one.</p>
                                    </form>
                                )}
                            </>
                        )}
                        {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-success' : 'text-destructive'}`}>{msg.text}</p>}
                        <div className="flex justify-end border-t border-border pt-3">
                            <button onClick={signOut} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md border border-border"><LogOut className="size-4" /> Done: sign out</button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
