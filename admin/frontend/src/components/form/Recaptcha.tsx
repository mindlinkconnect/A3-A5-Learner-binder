import { useEffect, useState, useRef } from 'react';
import { Turnstile } from '@marsidev/react-turnstile';
import HCaptcha from '@hcaptcha/react-hcaptcha';
import ReCAPTCHA from 'react-google-recaptcha';
import { api } from '@tracker/ui/lib/api.ts';
const QUERY = `query { captchaProviders { provider enabled } }`;
interface RecaptchaProps {
  onVerify: (token: string | null) => void;
}
type Provider = 'cloudflare_turnstile' | 'hcaptcha' | 'altcha' | 'google_recaptcha' | null;
export function Recaptcha({ onVerify }: RecaptchaProps) {
  const [activeProvider, setActiveProvider] = useState<Provider>(undefined as any);
  const hcaptchaRef = useRef<HCaptcha>(null);
  const altchaRef = useRef<HTMLElement>(null);
  useEffect(() => {
    api.post('/graphql', { query: QUERY }).then(res => {
      const list: { provider: string; enabled: boolean }[] = res.data.data?.captchaProviders || [];
      const active = list.find(p => p.enabled);
      const provider = (active?.provider as Provider) ?? null;
      setActiveProvider(provider);
      if (provider) onVerify(null);
    }).catch(() => setActiveProvider(null));
  }, []);
  useEffect(() => {
    if (activeProvider !== 'altcha') return;
    // Defines <altcha-widget>; loaded here, in the browser, because the element can't be defined during server rendering.
    void import('altcha');
    const el = altchaRef.current;
    if (!el) return;
    const handler = (e: any) => {
      if (e.detail?.state === 'verified') {
        onVerify(e.detail.payload ?? 'altcha-verified');
      } else {
        onVerify(null);
      }
    };
    el.addEventListener('statechange', handler);
    return () => el.removeEventListener('statechange', handler);
  }, [activeProvider, onVerify]);
  if (activeProvider === undefined) return null;
  if (activeProvider === null) return null;
  return (
    <div className="flex justify-center my-2">
      {activeProvider === 'cloudflare_turnstile' && (
        <Turnstile
          siteKey={import.meta.env.PUBLIC_TURNSTILE_SITE_KEY}
          onSuccess={onVerify}
          onExpire={() => onVerify(null)}
          onError={() => onVerify(null)}
        />
      )}
      {activeProvider === 'hcaptcha' && (
        <HCaptcha
          ref={hcaptchaRef}
          sitekey={import.meta.env.PUBLIC_HCAPTCHA_SITE_KEY}
          onVerify={onVerify}
          onExpire={() => onVerify(null)}
          onError={() => onVerify(null)}
        />
      )}
      {activeProvider === 'altcha' && (
        <altcha-widget
          ref={altchaRef}
          challengeurl={import.meta.env.PUBLIC_ALTCHA_CHALLENGE_URL}
          style={{ display: 'block' }}
        />
      )}
      {activeProvider === 'google_recaptcha' && (
        <ReCAPTCHA
          sitekey={import.meta.env.PUBLIC_RECAPTCHA_SITE_KEY}
          onChange={onVerify}
        />
      )}
    </div>
  );
}