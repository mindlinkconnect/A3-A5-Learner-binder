import { expect, it, vi } from 'vitest';
vi.mock('../src/platform/lib/prisma.js', () => ({ default: {} }));
vi.mock('../src/platform/core/audit/emit.js', () => ({ emitAudit: vi.fn() }));
const { credsOf, fromOf } = await import('../src/modules/email/index.js');
const { makeDriver } = await import('../src/platform/core/providers/registry.js');

it('keeps the saved secret when the form leaves it blank, replaces it otherwise', () => {
    const saved = { api_key: 'old' };
    expect(credsOf('resend', { secret: null }, saved)).toEqual({ api_key: 'old' });
    expect(credsOf('resend', { secret: 'new' }, saved)).toEqual({ api_key: 'new' });
    expect(credsOf('smtp', { host: 'mail.x.io', port: 465, user: 'me', secret: null }, { pass: 'pw' }))
        .toEqual({ host: 'mail.x.io', port: 465, secure: true, user: 'me', pass: 'pw' });
});

it('rejects unknown providers and bad SMTP settings', () => {
    expect(() => credsOf('ses', {}, {})).toThrow(/Unknown email provider/);
    expect(() => credsOf('smtp', { host: ' ' }, {})).toThrow(/Host is required/);
    expect(() => credsOf('smtp', { host: 'h', port: 70000 }, {})).toThrow(/Port/);
});

it('sends Gmail over smtp.gmail.com with the app password spaces removed', () => {
    const d: any = makeDriver('email', 'gmail', credsOf('gmail', { user: 'me@gmail.com', secret: 'abcd efgh ijkl mnop' }, {}), {});
    expect(d.buildTransportOptions()).toEqual({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: 'me@gmail.com', pass: 'abcdefghijklmnop' } });
});

it('accepts only a real address as From', () => {
    expect(fromOf('Acme <noreply@acme.com>')).toBe('Acme <noreply@acme.com>');
    expect(fromOf(' noreply@acme.com ')).toBe('noreply@acme.com');
    expect(fromOf('')).toBeUndefined();
    for (const bad of ['Escobar <EC SOLUTION>', 'Escobar', 'Acme <a@b.co']) expect(() => fromOf(bad)).toThrow(/From must be an email address/);
});

it('has no inbox for send-only providers or unsaved SMTP', async () => {
    const { mailboxFor } = await import('../src/modules/email/inbox.js');
    expect(() => mailboxFor('resend', {})).toThrow(/only sends email/);
    expect(() => mailboxFor('smtp', {})).toThrow(/Save the SMTP settings/);
    expect(() => mailboxFor('smtp', { host: 'smtp.zoho.com', port: 587 })).toThrow(/username and password/);
});

it('escapes the reply and quotes the original', async () => {
    const { replyHtml } = await import('../src/modules/email/index.js');
    const html = replyHtml('Hi <b>\nthanks', { from: 'Ann <a@x.io>', date: '2026-09-29T14:15:36Z', text: 'orig & more' });
    expect(html).toContain('<div>Hi &lt;b&gt;<br>thanks</div>');
    expect(html).toContain('Ann &lt;a@x.io&gt; wrote:');
    expect(html).toContain('orig &amp; more</blockquote>');
});

it('threads an SMTP reply with In-Reply-To and References', async () => {
    const { SmtpEmailDriver } = await import('../src/platform/core/providers/email-drivers.js');
    const sent: any[] = [];
    const d = new SmtpEmailDriver({ host: 'h' }, { from: 'me@x.io' }, () => ({ sendMail: async (o) => (sent.push(o), { messageId: 'm2' }) }));
    await d.send({ to: 'a@x.io', subject: 'Re: hi', html: '<p>ok</p>', inReplyTo: '<m1@x.io>' });
    expect(sent[0]).toMatchObject({ inReplyTo: '<m1@x.io>', references: '<m1@x.io>' });
});
