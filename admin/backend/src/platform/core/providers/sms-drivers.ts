import type { SmsDriver } from './registry.js';
interface SemaphoreCreds { api_key?: string }
interface SemaphoreConfig { sender_name?: string }
export class SemaphoreSmsDriver implements SmsDriver {
    readonly name = 'semaphore';
    constructor(private creds: SemaphoreCreds = {}, private cfg: SemaphoreConfig = {}) {}
    async send(input: { to: string; message: string; sender?: string }) {
        const apiKey = this.creds.api_key || process.env.SEMAPHORE_API_KEY || '';
        if (!apiKey) throw new Error('Semaphore is not configured — set SEMAPHORE_API_KEY or the provider credentials');
        // Semaphore takes 639… or 09…, not a leading +
        const body = new URLSearchParams({ apikey: apiKey, number: input.to.replace(/^\+/, ''), message: input.message });
        const sender = input.sender ?? this.cfg.sender_name;
        if (sender) body.set('sendername', sender);
        const res = await fetch('https://api.semaphore.co/api/v4/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
        });
        const json: any = await res.json().catch(() => null);
        if (!res.ok) throw new Error(`Semaphore send failed: ${res.status} ${JSON.stringify(json)}`);
        const first = Array.isArray(json) ? json[0] : json;
        return { id: first?.message_id != null ? String(first.message_id) : null };
    }
}
interface TwilioCreds { account_sid?: string; auth_token?: string }
interface TwilioConfig { from?: string }
export class TwilioSmsDriver implements SmsDriver {
    readonly name = 'twilio';
    constructor(private creds: TwilioCreds = {}, private cfg: TwilioConfig = {}) {}
    async send(input: { to: string; message: string; sender?: string }) {
        const sid = this.creds.account_sid || process.env.TWILIO_ACCOUNT_SID || '';
        const token = this.creds.auth_token || process.env.TWILIO_AUTH_TOKEN || '';
        const from = input.sender ?? this.cfg.from ?? process.env.TWILIO_FROM ?? '';
        if (!sid || !token) throw new Error('Twilio is not configured — set TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN or the provider credentials');
        if (!from) throw new Error('Twilio is not configured — set a from number in the provider config or TWILIO_FROM');
        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
            method: 'POST',
            headers: {
                Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({ To: input.to, From: from, Body: input.message }).toString(),
        });
        const json: any = await res.json().catch(() => null);
        if (!res.ok) throw new Error(`Twilio send failed: ${res.status} ${json?.message ?? ''}`);
        return { id: json?.sid ?? null };
    }
}
interface HttpGatewayCreds { token?: string }
interface HttpGatewayConfig { url?: string; sender_name?: string }
/**
 * Any HTTP SMS gateway, e.g. an Android phone running an SMS gateway app on the shop's network: POSTs
 * { to, message, sender } as JSON to the URL, with the token (if any) as a Bearer header. A 2xx answer is sent.
 */
export class HttpGatewaySmsDriver implements SmsDriver {
    readonly name = 'http';
    constructor(private creds: HttpGatewayCreds = {}, private cfg: HttpGatewayConfig = {}) {}
    async send(input: { to: string; message: string; sender?: string }) {
        if (!this.cfg.url) throw new Error('The SMS gateway has no URL — set it in the provider config');
        const res = await fetch(this.cfg.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(this.creds.token ? { Authorization: `Bearer ${this.creds.token}` } : {}) },
            body: JSON.stringify({ to: input.to, message: input.message, sender: input.sender ?? this.cfg.sender_name ?? null }),
            signal: AbortSignal.timeout(15_000),
        });
        const json: any = await res.json().catch(() => null);
        if (!res.ok) throw new Error(`SMS gateway answered ${res.status}${json?.error ? `: ${json.error}` : ''}`);
        return { id: json?.id != null ? String(json.id) : null };
    }
}
