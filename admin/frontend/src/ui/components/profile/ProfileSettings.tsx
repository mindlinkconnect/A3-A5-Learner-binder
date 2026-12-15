import { useState, useEffect } from 'react';
import {
  User, Shield, Monitor, Loader2, Check, X, Camera,
  Smartphone, Mail, KeyRound, MapPin, Trash2,
  AlertCircle, CheckCircle2, Lock, Eye, EyeOff, ChevronRight, LogOut, Copy,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Button, Input, Switch } from '@headlessui/react';
import { btnOutline, btnPrimary, inputCls, switchCls, switchThumbCls } from '../../lib/ui';
import { cn } from '../../lib/utils';
import { LANGUAGES, effectiveLanguage, useLanguageOptions, useTranslation } from '../../lib/i18n';
import { useStepUp } from '../auth/StepUp';
const gql = (query: string, variables?: any) => {
  const token = useAuthStore.getState().token;
  return api
    .post('/graphql', { query, variables }, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
    .then(r => { if (r.data.errors) throw new Error(r.data.errors[0]?.message); return r.data.data; });
};
const ME_Q        = `query { me { id email username firstName lastName first_name last_name display_name mobileNumber bio location company blog two_fa_enabled two_fa_method totp_verified } }`;
const TRUSTED_Q   = `query { myTrustedIps { id ip_address label last_seen created_at } }`;
const SESSIONS_Q  = `query { myLoginSessions { id ip_address user_agent created_at last_seen_at current active } }`;
const ACCT_SEC_Q  = `query { myAccountSecurity { two_fa_required backup_codes_left } }`;
const REVOKE_ONE  = `mutation($id:String!){ revokeLoginSession(id:$id) }`;
const REVOKE_REST = `mutation { revokeOtherLoginSessions }`;
const GEN_CODES   = `mutation { generateBackupCodes }`;
const UPD_PROFILE = `mutation($first_name:String,$last_name:String,$username:String,$mobile_number:String,$bio:String,$location:String,$company:String,$blog:String){ updateProfile(first_name:$first_name,last_name:$last_name,username:$username,mobile_number:$mobile_number,bio:$bio,location:$location,company:$company,blog:$blog){ id firstName lastName first_name last_name username mobileNumber bio location company blog } }`;
// Binder #56: the name learners and families see ("Teacher Ana"); saved on its own so other apps' profiles never send it.
const UPD_SHOWN_NAME = `mutation($d:String){ updateProfile(display_name:$d){ id display_name } }`;
const CHG_PW      = `mutation($current_password:String!,$new_password:String!){ changePassword(current_password:$current_password,new_password:$new_password) }`;
const GEN_TOTP    = `mutation { generateTotpSecret { secret qrCodeDataUrl } }`;
const CONFIRM_TOTP= `mutation($code:String!){ confirmTotp(code:$code) }`;
const SET_2FA     = `mutation($enabled:Boolean!,$method:String){ setTwoFa(enabled:$enabled,method:$method) }`;
const DIS_TOTP    = `mutation { disableTotp }`;
// The change-password rules while typing (nothing is saved), and moving 2-step to a new phone.
const CHECK_PW    = `query($c:String!,$n:String!){ checkNewPassword(current_password:$c, new_password:$n) }`;
const MOVE_START  = `mutation { startAuthenticatorMove }`;
const MOVE_FINISH = `mutation($p:String!,$c:String!){ finishAuthenticatorMove(pending:$p, code:$c) }`;
const DEL_IP      = `mutation($id:String!){ removeTrustedIp(id:$id) }`;
type Tab = 'profile' | 'password' | '2fa' | 'sessions';
const TABS: Tab[] = ['profile', 'password', '2fa', 'sessions'];
/** "Chrome on Windows" from a user agent; good enough to tell your devices apart. */
function deviceName(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}
function Msg({ type, text }: { type: 'ok'|'err'; text: string }) {
  return (
    <div className={`flex items-center gap-2.5 px-4 py-3 rounded-lg border text-sm ${type==='ok' ? 'text-success bg-success/10 border-success/20' : 'text-destructive bg-destructive/10 border-destructive/20'}`}>
      {type==='ok' ? <CheckCircle2 className="w-4 h-4 shrink-0"/> : <AlertCircle className="w-4 h-4 shrink-0"/>}
      {text}
    </div>
  );
}
function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[260px_1fr] gap-10 py-8 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {desc && <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{desc}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}
const SET_LANGUAGE = `mutation($language:String){ updateProfile(language:$language){ id language } }`;
// Saved on the profile, so it follows the user to every device; the app shell switches to it (lib/i18n.ts).
function LanguageSection() {
  const { t } = useTranslation();
  const { user, updateUser } = useAuthStore();
  // Only the languages the administrator has switched on (Settings > General).
  const opts = useLanguageOptions();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = async (language: string) => {
    setSaved(false); setError(null);
    try { const d = await gql(SET_LANGUAGE, { language }); updateUser({ language: d.updateProfile.language }); setSaved(true); }
    catch (e: any) { setError(e.message); }
  };
  return (
    <Section title={t('language.title')} desc={t('language.desc')}>
      <div className="space-y-3 max-w-xs">
        {saved && <Msg type="ok" text={t('language.saved')}/>}
        {error && <Msg type="err" text={error}/>}
        <div className="space-y-1.5">
          <label htmlFor="ui-language" className="text-xs font-medium text-muted-foreground">{t('language.label')}</label>
          <select id="ui-language" value={effectiveLanguage(user?.language, opts)} onChange={(e) => change(e.target.value)} className={inputCls}>
            {LANGUAGES.filter((l) => opts.enabled.includes(l.code)).map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.label}</option>)}
          </select>
        </div>
      </div>
    </Section>
  );
}
function ProfileTab({ user, onUpdated }: { user: any; onUpdated: (u: any) => void }) {
  const [form, setForm] = useState({
    first_name: user?.first_name ?? '', last_name: user?.last_name ?? '',
    username: user?.username ?? '', mobile_number: user?.mobileNumber ?? '',
    bio: user?.bio ?? '', location: user?.location ?? '',
    company: user?.company ?? '', blog: user?.blog ?? '',
  });
  // Only Binder staff have learners and families who see their name.
  const [binder, setBinder] = useState(false);
  const [shown, setShown] = useState<string>(user?.display_name ?? '');
  useEffect(() => { gql(`{ myGroupDomain }`).then((d) => setBinder(d.myGroupDomain === 'binder')).catch(() => {}); }, []);
  useEffect(() => { setShown(user?.display_name ?? ''); }, [user?.display_name]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{type:'ok'|'err';text:string}|null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>) => setForm(p => ({...p,[k]:e.target.value}));
  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const d = await gql(UPD_PROFILE, form);
      if (binder) await gql(UPD_SHOWN_NAME, { d: shown.trim() });
      onUpdated({ ...d.updateProfile, ...(binder ? { display_name: shown.trim() || null } : {}) }); setMsg({type:'ok',text:'Profile saved.'});
    }
    catch(e:any) { setMsg({type:'err',text:e.message}); }
    finally { setSaving(false); }
  };
  return (
    <div>
      <LanguageSection/>
      <Section title="Basic info" desc="Your name and handle shown across the platform.">
        <div className="space-y-4">
          {msg && <Msg type={msg.type} text={msg.text}/>}
          <div className="grid grid-cols-2 gap-4">
            {[{label:'First name',key:'first_name'},{label:'Last name',key:'last_name'}].map(({label,key})=>(
              <div key={key} className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{label}</label>
                <Input value={(form as any)[key]} onChange={set(key)} placeholder={label} className={inputCls}/>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Username</label>
              <Input value={form.username} onChange={set('username')} placeholder="johndoe" className={inputCls}/>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Mobile number</label>
              <Input value={form.mobile_number} onChange={set('mobile_number')} placeholder="+1 555 000 0000" className={inputCls}/>
            </div>
          </div>
          {binder && (
            <div className="space-y-1.5">
              <label htmlFor="shown-name" className="text-xs font-medium text-muted-foreground">Name learners and families see</label>
              <Input id="shown-name" value={shown} maxLength={60} onChange={(e) => setShown(e.target.value)} placeholder={`Teacher ${form.first_name || 'Ana'}`} className={inputCls}/>
              <p className="text-xs text-muted-foreground">Shown in the family app: their child's teacher, conferences and the calendar. Leave it empty to show {`${form.first_name} ${form.last_name}`.trim() || 'your full name'}. Your photo, if you add one, shows beside it.</p>
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Bio</label>
            <textarea value={form.bio} onChange={set('bio')} placeholder="A short bio…" rows={3}
              className="w-full px-3 py-2 text-sm bg-input/30 border border-input rounded-lg text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring resize-none"/>
          </div>
        </div>
      </Section>
      <Section title="Online presence" desc="Where people can find you.">
        <div className="space-y-4">
          {[{label:'Location',key:'location',ph:'City, Country'},{label:'Company',key:'company',ph:'Acme Inc.'},{label:'Blog / website',key:'blog',ph:'https://example.com'}].map(({label,key,ph})=>(
            <div key={key} className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">{label}</label>
              <Input value={(form as any)[key]} onChange={set(key)} placeholder={ph} className={inputCls}/>
            </div>
          ))}
          <Button onClick={save} disabled={saving} className={cn(btnPrimary, 'gap-2 mt-1')}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin"/> : <Check className="w-4 h-4"/>}
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </Section>
    </div>
  );
}
// Module-level so React keeps the same component type across renders; defined inside
// PasswordTab it remounted on every keystroke and the input lost focus.
function PwField({label,val,setV,show,toggle}:{label:string;val:string;setV:(v:string)=>void;show:boolean;toggle:()=>void}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="relative">
        <Input type={show?'text':'password'} value={val} onChange={e=>setV(e.target.value)} placeholder="••••••••" className={cn(inputCls, 'pr-10')}/>
        <button type="button" onClick={toggle} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
        </button>
      </div>
    </div>
  );
}
type PwCheck = { min_length: number; history_kept: number; current_ok: boolean; history_ok: boolean | null; leak_ok: boolean | null };
/** One rule of the live checklist: met, not met, or not known yet (with why). */
function Rule({ ok, text, wait }: { ok: boolean | null; text: string; wait?: string }) {
  return (
    <li className={cn('flex items-center gap-1.5 text-xs', ok === true ? 'text-success' : ok === false ? 'text-destructive' : 'text-muted-foreground')}>
      {ok === true ? <Check className="w-3.5 h-3.5"/> : ok === false ? <X className="w-3.5 h-3.5"/> : <span className="w-3.5 text-center">·</span>}
      <span>{text}{ok === null && wait ? ` (${wait})` : ''}</span>
    </li>
  );
}
function PasswordTab() {
  const [cur, setCur] = useState(''); const [nxt, setNxt] = useState(''); const [con, setCon] = useState('');
  // Length here at once; recent and leaked on the server after a pause (recent needs the right current password).
  const [check, setCheck] = useState<PwCheck | null>(null);
  useEffect(() => {
    if (!nxt) { setCheck(null); return; }
    const t = setTimeout(() => { gql(CHECK_PW, { c: cur, n: nxt }).then((d) => setCheck(d.checkNewPassword)).catch(() => setCheck(null)); }, 600);
    return () => clearTimeout(t);
  }, [cur, nxt]);
  const min = check?.min_length ?? 10;
  const [showCur, setShowCur] = useState(false); const [showNxt, setShowNxt] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{type:'ok'|'err';text:string}|null>(null);
  const save = async () => {
    if (nxt !== con) { setMsg({type:'err',text:'Passwords do not match.'}); return; }
    if (nxt.length < 10) { setMsg({type:'err',text:'Minimum 10 characters.'}); return; }
    setSaving(true); setMsg(null);
    try { await gql(CHG_PW, {current_password:cur,new_password:nxt}); setMsg({type:'ok',text:'Password changed.'}); setCur(''); setNxt(''); setCon(''); }
    catch(e:any) { setMsg({type:'err',text:e.message}); }
    finally { setSaving(false); }
  };
  return (
    <Section title="Change password" desc="At least 10 characters, not one of your last 5, and not found in known leaked passwords. Changing it signs out your other devices and sends you a confirmation email.">
      <div className="space-y-4 max-w-sm">
        {msg && <Msg type={msg.type} text={msg.text}/>}
        <PwField label="Current password" val={cur} setV={setCur} show={showCur} toggle={()=>setShowCur(p=>!p)}/>
        <PwField label="New password" val={nxt} setV={setNxt} show={showNxt} toggle={()=>setShowNxt(p=>!p)}/>
        {nxt && (
          <ul aria-live="polite" aria-label="Password rules" className="space-y-1">
            <Rule ok={nxt.length >= min} text={`At least ${min} characters`}/>
            <Rule ok={check?.history_ok ?? null} text={`Not one of your last ${check?.history_kept ?? 5} passwords`} wait={!cur ? 'enter your current password to check' : check && !check.current_ok ? 'the current password is not right' : undefined}/>
            <Rule ok={check?.leak_ok ?? null} text="Not found in known leaked passwords" wait={nxt.length < min ? 'checked once it is long enough' : undefined}/>
          </ul>
        )}
        <PwField label="Confirm new password" val={con} setV={setCon} show={showNxt} toggle={()=>setShowNxt(p=>!p)}/>
        {con && <ul aria-live="polite"><Rule ok={con === nxt} text={con === nxt ? 'Matches' : "Doesn't match yet"}/></ul>}
        <Button onClick={save} disabled={saving||!cur||!nxt||!con} className={cn(btnPrimary, 'gap-2')}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin"/> : <KeyRound className="w-4 h-4"/>}
          {saving ? 'Updating…' : 'Update password'}
        </Button>
      </div>
    </Section>
  );
}
function TotpWizard({ onDone, onCancel }: { onDone:()=>void; onCancel:()=>void }) {
  const [step, setStep] = useState<'qr'|'verify'>('qr');
  const [qr, setQr] = useState<{secret:string;qrCodeDataUrl:string}|null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string|null>(null);
  useEffect(() => {
    gql(GEN_TOTP).then(d => setQr(d.generateTotpSecret)).catch(e => setErr(e.message)).finally(() => setLoading(false));
  }, []);
  // Called with the fresh value when the 6th digit is typed, before state has caught up.
  const verify = async (value = code) => {
    if (value.length < 6) return;
    setBusy(true); setErr(null);
    try { await gql(CONFIRM_TOTP, {code: value}); onDone(); }
    catch(e:any) { setErr(e.message); setCode(''); }
    finally { setBusy(false); }
  };
  if (loading) return <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary"/></div>;
  if (!qr) return (
    <div className="space-y-4">
      <Msg type="err" text={err ?? 'Could not generate authenticator secret.'}/>
      <Button className={btnOutline} onClick={onCancel}><X className="w-4 h-4 mr-1.5"/> Close</Button>
    </div>
  );
  return step === 'qr' ? (
    <div className="space-y-5">
      <div className="flex gap-6 items-start">
        <img src={qr!.qrCodeDataUrl} alt="QR" className="w-36 h-36 rounded-xl border border-border shrink-0"/>
        <div className="space-y-3 pt-1 min-w-0">
          <p className="text-sm text-muted-foreground">Scan with <strong className="text-foreground">Google Authenticator</strong>, <strong className="text-foreground">Authy</strong>, or any compatible app.</p>
          <div className="p-3 rounded-lg bg-muted/40 border border-border">
            <p className="text-xs text-muted-foreground mb-1">Manual key:</p>
            <code className="text-xs font-mono text-primary break-all select-all">{qr!.secret}</code>
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={()=>setStep('verify')} className={btnPrimary}><Check className="w-4 h-4"/> I've added it</Button>
        <Button className={btnOutline} onClick={onCancel}><X className="w-4 h-4 mr-1.5"/> Cancel</Button>
      </div>
    </div>
  ) : (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app.</p>
      {err && <Msg type="err" text={err}/>}
      <Input aria-label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={code}
        onChange={e=>{ const v=e.target.value.replace(/\D/g,'').slice(0,6); setCode(v); if (v.length===6) verify(v); }}
        className={cn(inputCls, 'h-12 w-52 text-center font-mono text-xl tracking-[0.5em] indent-[0.5em]')}/>
      <div className="flex gap-2">
        <Button onClick={()=>verify()} disabled={busy||code.length<6} className={cn(btnPrimary, 'gap-1.5')}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin"/> : <Check className="w-4 h-4"/>}
          {busy ? 'Verifying…' : 'Confirm & enable'}
        </Button>
        <Button className={btnOutline} onClick={()=>setStep('qr')}><ChevronRight className="w-4 h-4 mr-1 rotate-180"/> Back</Button>
      </div>
    </div>
  );
}
function TwoFaTab({ user, onUpdated }: { user:any; onUpdated:()=>void }) {
  const [enabled, setEnabled] = useState<boolean>(user?.two_fa_enabled ?? false);
  const [method, setMethod] = useState<'totp'|'email'>(user?.two_fa_method==='totp'?'totp':'email');
  const [totpOk, setTotpOk] = useState<boolean>(user?.totp_verified ?? false);
  const [wizard, setWizard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{type:'ok'|'err';text:string}|null>(null);
  const [sec, setSec] = useState<{two_fa_required:boolean;backup_codes_left:number}|null>(null);
  // Which methods the administrator allows (Settings > Auth Policy); the one already in use always shows.
  const [opts, setOpts] = useState<{ allow_totp: boolean; allow_email_2fa: boolean } | null>(null);
  useEffect(() => { gql(`{ twoFaOptions }`).then((d) => {
    setOpts(d.twoFaOptions);
    if (!user?.two_fa_enabled && d.twoFaOptions && !d.twoFaOptions.allow_email_2fa && d.twoFaOptions.allow_totp) setMethod('totp');
  }).catch(() => {}); }, []);
  const allowed = (id: 'totp' | 'email') => !opts || (id === 'totp' ? opts.allow_totp : opts.allow_email_2fa) || (enabled && method === id);
  const loadSec = () => gql(ACCT_SEC_Q).then(d => setSec(d.myAccountSecurity)).catch(() => {});
  useEffect(() => { loadSec(); }, []);
  const toggle = async (val: boolean) => {
    setBusy(true); setMsg(null);
    try {
      if (val && method==='totp' && !totpOk) { setWizard(true); setBusy(false); return; }
      await gql(SET_2FA, {enabled:val, method:val?method:null});
      setEnabled(val); setMsg({type:'ok',text:val?'2FA enabled.':'2FA disabled.'}); onUpdated(); loadSec();
    } catch(e:any) { setMsg({type:'err',text:e.message}); }
    finally { setBusy(false); }
  };
  const wizardDone = async () => {
    setWizard(false); setTotpOk(true);
    try { await gql(SET_2FA,{enabled:true,method:'totp'}); setEnabled(true); setMsg({type:'ok',text:'Authenticator app enabled.'}); onUpdated(); loadSec(); }
    catch(e:any) { setMsg({type:'err',text:e.message}); }
  };
  const removeTotp = async () => {
    setBusy(true);
    try { await gql(DIS_TOTP); setEnabled(false); setTotpOk(false); setMethod('email'); setMsg({type:'ok',text:'Authenticator removed.'}); onUpdated(); }
    catch(e:any) { setMsg({type:'err',text:e.message}); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <Section title="Two-factor authentication" desc="When enabled, logins from unrecognized IPs require a second verification step.">
        <div className="space-y-5">
          {sec?.two_fa_required && !enabled && (
            <div role="alert" className="flex items-start gap-2.5 px-4 py-3 rounded-lg border text-sm text-warning bg-warning/10 border-warning/30">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5"/>
              <span>Your company requires two-step sign-in for your role. Turn it on below to keep using the app.</span>
            </div>
          )}
          {msg && <Msg type={msg.type} text={msg.text}/>}
          {}
          <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-muted/30">
            <div>
              <p className="text-sm font-medium">{enabled ? '2FA is enabled' : '2FA is disabled'}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{enabled ? `Active via ${method==='totp'?'authenticator app':'email codes'}` : 'Password-only login'}</p>
            </div>
            <Switch checked={enabled} onChange={toggle} disabled={busy || (enabled && !!sec?.two_fa_required)} aria-label="Two-factor authentication" className={switchCls}><span className={switchThumbCls}/></Switch>
          </div>
          {}
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-2.5">Verification method</p>
            <div className="grid grid-cols-2 gap-3">
              {([
                {id:'email' as const, icon:<Mail className="w-5 h-5"/>, label:'Email code', desc:'One-time code sent to your email address'},
                {id:'totp'  as const, icon:<Smartphone className="w-5 h-5"/>, label:'Authenticator app', desc:'Google Authenticator, Authy, 1Password'},
              ]).filter((opt) => allowed(opt.id)).map(opt=>(
                <button key={opt.id} onClick={()=>!enabled&&setMethod(opt.id)} disabled={enabled}
                  className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-all ${method===opt.id?'border-primary bg-primary/5 ring-1 ring-primary/20':'border-border bg-muted/20 hover:bg-muted/40'} disabled:cursor-default disabled:opacity-60`}>
                  <span className={`mt-0.5 shrink-0 ${method===opt.id?'text-primary':'text-muted-foreground'}`}>{opt.icon}</span>
                  <span>
                    <p className="text-sm font-semibold text-foreground">{opt.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{opt.desc}</p>
                  </span>
                </button>
              ))}
            </div>
          </div>
          {}
          {wizard && (
            <div className="p-5 rounded-xl border border-primary/30 bg-primary/5">
              <p className="text-sm font-semibold mb-4">Set up your authenticator app</p>
              <TotpWizard onDone={wizardDone} onCancel={()=>setWizard(false)}/>
            </div>
          )}
          {method==='totp' && totpOk && enabled && (!opts || opts.allow_totp) && <MoveAuthenticator/>}
          {method==='totp' && totpOk && enabled && !sec?.two_fa_required && (
            <button onClick={removeTotp} disabled={busy} className="text-xs text-destructive hover:text-destructive/75 transition-colors">
              Remove authenticator app and disable 2FA
            </button>
          )}
          {enabled && sec?.two_fa_required && <p className="text-xs text-muted-foreground">Your company requires two-step sign-in for your role, so it can't be switched off.</p>}
        </div>
      </Section>
      {enabled && <BackupCodes left={sec?.backup_codes_left ?? 0} onChanged={loadSec}/>}
    </div>
  );
}
/**
 * New phone: a new key, held by the server as pending until the new app's code is confirmed, so the old app keeps
 * working until then. Both steps need "Confirm it's you" (password, and a code or backup code).
 */
function MoveAuthenticator() {
  const step = useStepUp();
  const [move, setMove] = useState<{ secret: string; qrCodeDataUrl: string; pending: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{type:'ok'|'err';text:string}|null>(null);
  const run = async (f: () => Promise<void>) => { setBusy(true); setMsg(null); try { await f(); } catch (e: any) { if (e.message !== 'Cancelled') setMsg({ type: 'err', text: e.message }); } finally { setBusy(false); } };
  const start = () => run(async () => { setMove(await step.run(async () => (await gql(MOVE_START)).startAuthenticatorMove)); });
  const finish = () => run(async () => { await step.run(() => gql(MOVE_FINISH, { p: move!.pending, c: code.trim() })); setMove(null); setCode(''); setMsg({ type: 'ok', text: 'Moved. Sign-in codes now come from the new phone; the old app no longer works.' }); });
  return (
    <div className="space-y-3">
      {step.dialog}
      {msg && <Msg type={msg.type} text={msg.text}/>}
      {!move ? (
        <button onClick={start} disabled={busy} className={cn(btnOutline, 'gap-2')}><Smartphone className="w-4 h-4"/> Move to a new authenticator</button>
      ) : (
        <div className="p-5 rounded-xl border border-primary/30 bg-primary/5 space-y-3" aria-label="Move to a new authenticator">
          <p className="text-sm font-semibold">New phone?</p>
          <p className="text-xs text-muted-foreground">On the new phone, scan this with the authenticator app (or type the key), then enter the code it shows. Your old app keeps working until you finish.</p>
          <img src={move.qrCodeDataUrl} alt="QR code for the new authenticator app" className="w-40 h-40"/>
          <p className="font-mono text-xs select-all break-all">{move.secret}</p>
          <Input aria-label="Code from the new app" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={cn(inputCls, 'w-40 font-mono tracking-widest')}/>
          <div className="flex gap-2">
            <Button onClick={finish} disabled={busy || code.length !== 6} className={btnPrimary}>{busy ? <Loader2 className="w-4 h-4 animate-spin"/> : <Check className="w-4 h-4 mr-1"/>} Finish the move</Button>
            <Button onClick={() => { setMove(null); setCode(''); }} className={btnOutline}><X className="w-4 h-4 mr-1"/> Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
/**
 * Binder #56 the profile photo: JPEG, PNG or WebP up to 8 MB, sent through the private file store (encrypted, scanned)
 * and shown from a link that expires.
 */
function ProfilePhoto({ initials }: { initials: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const base = String(api.defaults.baseURL ?? '').replace(/\/+$/, '');
  const load = () => gql(`{ myPhotoUrl }`).then((d) => setUrl(d.myPhotoUrl ? (d.myPhotoUrl.startsWith('/') ? `${base}${d.myPhotoUrl}` : d.myPhotoUrl) : null)).catch(() => {});
  useEffect(() => { load(); }, []);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setErr(null);
    try {
      const t = (await gql(`mutation($i:JSON!){ startProfilePhotoUpload(input:$i) }`, { i: { file_name: file.name, mime_type: file.type, size: file.size } })).startProfilePhotoUpload;
      await api.post(t.url, file, { headers: { 'Content-Type': 'application/octet-stream' } }).catch((e: any) => { throw new Error(e?.response?.data?.error ?? e.message); });
      await load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async () => { try { await gql(`mutation { removeProfilePhoto }`); setUrl(null); } catch (e: any) { setErr(e.message); } };
  return (
    <div className="mb-3">
      <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-lilac flex items-center justify-center text-primary-foreground text-lg font-bold shadow-md overflow-visible">
        {url ? <img src={url} alt="Your photo" className="w-14 h-14 rounded-2xl object-cover"/> : initials}
        <label title="Change photo" className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-card border border-border flex items-center justify-center hover:bg-muted transition-colors cursor-pointer">
          {busy ? <Loader2 className="w-2.5 h-2.5 animate-spin text-muted-foreground"/> : <Camera className="w-2.5 h-2.5 text-muted-foreground"/>}
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Change photo" className="sr-only" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }}/>
        </label>
      </div>
      {url && <button onClick={remove} className="mt-1.5 text-[11px] text-destructive hover:text-destructive/75">Remove photo</button>}
      {err && <p role="alert" className="mt-1 text-[11px] text-destructive">{err}</p>}
    </div>
  );
}
function BackupCodes({ left, onChanged }: { left: number; onChanged: () => void }) {
  const [codes, setCodes] = useState<string[]|null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string|null>(null);
  const generate = async () => {
    if (left > 0 && !window.confirm('Make new backup codes? Your current codes will stop working.')) return;
    setBusy(true); setErr(null); setCopied(false);
    try { const d = await gql(GEN_CODES); setCodes(d.generateBackupCodes); onChanged(); }
    catch(e:any) { setErr(e.message); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(codes!.join('\n')); setCopied(true); } catch { setErr('Could not copy. Select the codes and copy them yourself.'); }
  };
  return (
    <Section title="Backup codes" desc="If you lose your phone or can't get the email code, sign in with one of these. Each code works once.">
      <div className="space-y-4">
        {err && <Msg type="err" text={err}/>}
        {codes ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Save these somewhere safe now. They won't be shown again.</p>
            <ul aria-label="Backup codes" className="grid grid-cols-2 gap-2 max-w-sm p-4 rounded-xl border border-border bg-muted/30 font-mono text-sm select-all">
              {codes.map(c => <li key={c}>{c}</li>)}
            </ul>
            <div className="flex gap-2">
              <Button onClick={copy} className={cn(btnOutline, 'gap-1.5')}>{copied ? <Check className="w-4 h-4"/> : <Copy className="w-4 h-4"/>}{copied ? 'Copied' : 'Copy codes'}</Button>
              <Button onClick={()=>setCodes(null)} className={btnPrimary}>I've saved them</Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border bg-muted/30">
            <p className="text-sm">{left > 0 ? `${left} of 10 codes left` : 'No backup codes yet'}</p>
            <Button onClick={generate} disabled={busy} className={cn(left > 0 ? btnOutline : btnPrimary, 'gap-1.5')}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin"/> : <KeyRound className="w-4 h-4"/>}
              {left > 0 ? 'Make new codes' : 'Make backup codes'}
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}
function SessionsTab() {
  const [ips, setIps] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string|null>(null);
  const [err, setErr] = useState<string|null>(null);
  const load = async () => {
    setLoading(true); setErr(null);
    try {
      const [a, b] = await Promise.all([gql(TRUSTED_Q), gql(SESSIONS_Q)]);
      setIps(a.myTrustedIps ?? []); setSessions(b.myLoginSessions ?? []);
    } catch(e:any) { setErr(e.message); }
    finally { setLoading(false); }
  };
  useEffect(()=>{ load(); },[]);
  const [signingOut, setSigningOut] = useState<string|null>(null);
  const signOut = async (id: string | 'others') => {
    if (id === 'others' && !window.confirm('Sign out every other device? They will need to sign in again.')) return;
    setSigningOut(id); setErr(null);
    try { await gql(id === 'others' ? REVOKE_REST : REVOKE_ONE, id === 'others' ? undefined : { id }); await load(); }
    catch(e:any) { setErr(e.message); }
    finally { setSigningOut(null); }
  };
  const removeIp = async (id: string) => {
    setRemoving(id); setErr(null);
    try { await gql(DEL_IP,{id}); setIps(p=>p.filter(i=>i.id!==id)); }
    catch(e:any) { setErr(e.message); }
    finally { setRemoving(null); }
  };
  const fmt = (d: string | number | null) => {
    if (!d) return '—';
    const n = Number(d);
    const dt = new Date(Number.isFinite(n) && String(d).length >= 12 ? n : d);
    return isNaN(dt.getTime()) ? '—' : dt.toLocaleString();
  };
  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-primary"/></div>;
  const devices = sessions.filter((s:any) => s.active);
  return (
    <div>
      {err && <Msg type="err" text={err}/>}
      <Section title="Signed-in devices" desc="Everywhere you're signed in now. Sign out a device you don't recognise, or one that's lost. Changing your password signs out all the others.">
        <div className="space-y-3">
          {devices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No other signed-in devices.</p>
          ) : (
            <ul className="rounded-xl border border-border overflow-hidden">
              {devices.map((s:any) => (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3 border-b border-border/40 last:border-0 bg-card">
                  <Monitor className="w-4 h-4 text-muted-foreground shrink-0"/>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{deviceName(s.user_agent)}{s.current && <span className="ml-2 text-xs font-medium text-success">This device</span>}</p>
                    <p className="text-xs text-muted-foreground truncate">{s.ip_address ?? '—'} · last active {fmt(s.last_seen_at ?? s.created_at)}</p>
                  </div>
                  {!s.current && (
                    <Button onClick={()=>signOut(s.id)} disabled={!!signingOut} className={cn(btnOutline, 'gap-1.5 shrink-0')}>
                      {signingOut===s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <LogOut className="w-3.5 h-3.5"/>} Sign out
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {devices.some((s:any) => !s.current) && (
            <Button onClick={()=>signOut('others')} disabled={!!signingOut} className={cn(btnOutline, 'gap-1.5 text-destructive')}>
              {signingOut==='others' ? <Loader2 className="w-4 h-4 animate-spin"/> : <LogOut className="w-4 h-4"/>} Sign out all other devices
            </Button>
          )}
        </div>
      </Section>
      <Section title="Trusted locations" desc="Logins from these IP addresses bypass 2FA. Added automatically after a successful verification.">
        {ips.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/20 px-6 py-10 text-center">
            <MapPin className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3"/>
            <p className="text-sm text-muted-foreground">No trusted IPs yet.</p>
            <p className="text-xs text-muted-foreground/60 mt-1">They're added automatically when you verify 2FA on a new device.</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="grid bg-muted/50 border-b border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground" style={{gridTemplateColumns:'1fr 1fr 1fr 44px'}}>
              <span>IP Address</span><span>Label</span><span>Last seen</span><span/>
            </div>
            {ips.map(ip=>(
              <div key={ip.id} className="grid items-center px-4 py-3 border-b border-border/40 last:border-0 bg-card hover:bg-muted/20 transition-colors" style={{gridTemplateColumns:'1fr 1fr 1fr 44px'}}>
                <span className="text-sm font-mono">{ip.ip_address}</span>
                <span className="text-sm text-muted-foreground">{ip.label ?? '—'}</span>
                <span className="text-xs text-muted-foreground">{fmt(ip.last_seen)}</span>
                <button onClick={()=>removeIp(ip.id)} disabled={removing===ip.id} className="flex justify-center text-muted-foreground hover:text-destructive transition-colors">
                  {removing===ip.id ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Trash2 className="w-3.5 h-3.5"/>}
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>
      {}
      <Section title="Login history" desc="Last 20 recorded sessions for your account.">
        {sessions.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/20 px-6 py-10 text-center">
            <Monitor className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3"/>
            <p className="text-sm text-muted-foreground">No sessions recorded yet.</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden">
            <div className="grid bg-muted/50 border-b border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground" style={{gridTemplateColumns:'1fr 1fr 1fr'}}>
              <span>Device</span><span>IP Address</span><span>Date &amp; Time</span>
            </div>
            {sessions.map((s:any)=>(
              <div key={s.id} className="grid items-center px-4 py-3 border-b border-border/40 last:border-0 bg-card hover:bg-muted/20 transition-colors" style={{gridTemplateColumns:'1fr 1fr 1fr'}}>
                <span className="text-sm truncate">{deviceName(s.user_agent)}</span>
                <span className="text-sm font-mono">{s.ip_address ?? '—'}</span>
                <span className="text-xs text-muted-foreground">{fmt(s.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
export function ProfileSettings() {
  const { updateUser } = useAuthStore();
  const [tab, setTab] = useState<Tab>(() => {
    const t = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
    return TABS.includes(t as Tab) ? (t as Tab) : 'profile';
  });
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const fetchUser = async () => {
    try { const d = await gql(ME_Q); setUser(d.me); } catch {}
    finally { setLoading(false); }
  };
  useEffect(()=>{ fetchUser(); },[]);
  const onProfileUpdated = (u: any) => {
    setUser((p:any)=>({...p,...u}));
    updateUser({ firstName: u.firstName ?? u.first_name, lastName: u.lastName ?? u.last_name, username: u.username, mobileNumber: u.mobileNumber });
  };
  if (loading) return <div className="flex items-center justify-center h-full"><Loader2 className="w-6 h-6 animate-spin text-primary"/></div>;
  const initials = `${user?.first_name?.[0]??''}${user?.last_name?.[0]??''}`.toUpperCase() || '?';
  const NAV: { id: Tab; icon: React.ReactNode; label: string }[] = [
    { id: 'profile',  icon: <User    className="w-4 h-4"/>, label: 'Profile'   },
    { id: 'password', icon: <Lock    className="w-4 h-4"/>, label: 'Password'  },
    { id: '2fa',      icon: <Shield  className="w-4 h-4"/>, label: '2FA'       },
    { id: 'sessions', icon: <Monitor className="w-4 h-4"/>, label: 'Sessions'  },
  ];
  return (
    <div className="flex h-full overflow-hidden">
      {}
      <aside className="w-56 shrink-0 border-r border-border flex flex-col overflow-y-auto bg-card/30">
        {}
        <div className="px-4 py-5 border-b border-border">
          <ProfilePhoto initials={initials}/>
          <p className="text-sm font-semibold leading-tight truncate">{user?.first_name} {user?.last_name}</p>
          <p className="text-xs text-muted-foreground truncate mt-0.5">{user?.email}</p>
          <div className="mt-2">
            {user?.two_fa_enabled
              ? <span className="inline-flex items-center gap-1 text-xs text-success font-medium"><Shield className="w-3 h-3"/> 2FA on</span>
              : <span className="inline-flex items-center gap-1 text-xs text-muted-foreground/50"><Shield className="w-3 h-3"/> 2FA off</span>}
          </div>
        </div>
        {}
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV.map(n=>(
            <button key={n.id} onClick={()=>setTab(n.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${tab===n.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
              {n.icon}{n.label}
            </button>
          ))}
        </nav>
      </aside>
      {}
      <main className="flex-1 overflow-y-auto">
        <div className="px-8 py-6">
          {tab==='profile'  && <ProfileTab  user={user} onUpdated={onProfileUpdated}/>}
          {tab==='password' && <PasswordTab/>}
          {tab==='2fa'      && <TwoFaTab    user={user} onUpdated={fetchUser}/>}
          {tab==='sessions' && <SessionsTab/>}
        </div>
      </main>
    </div>
  );
}
