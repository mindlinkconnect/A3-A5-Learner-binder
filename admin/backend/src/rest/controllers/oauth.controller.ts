import prisma from '../../platform/lib/prisma.js';
import { Request, Response, NextFunction } from 'express';
import passport from '../../config/passport.js';
import { issueSession } from '../../platform/core/auth/security.js';
import { config } from '../../platform/config/index.js';
// The shared client: every write goes through its hooks (lib/prisma.ts)
const db = prisma as any;
export async function oauthConfig(_req: Request, res: Response) {
    const providers = await db.oAuthProvider.findMany({ orderBy: { provider: 'asc' } });
    const clientIdMap: Record<string, string> = {
        github: config.oauth.github.clientId,
        google: config.oauth.google.clientId,
        facebook: config.oauth.facebook.clientId,
    };
    const result = providers
        .filter((p: any) => p.enabled && clientIdMap[p.provider])
        .map((p: any) => ({ provider: p.provider, clientId: clientIdMap[p.provider] }));
    res.json(result);
}
export function oauthCallback(req: Request, res: Response, next: NextFunction) {
    const provider = req.params.provider as string;
    passport.authenticate(provider, { session: false }, (err: any, result: any) => {
        if (err || !result) {
            return res.status(401).json({ error: err?.message ?? 'Authentication failed' });
        }
        issueSession(result.user.id, req)
            .then((token) => res.json({ token, user: result.user }))
            .catch(next);
    })(req, res, next);
}
export function oauthInitiate(req: Request, res: Response, next: NextFunction) {
    const provider = req.params.provider as string;
    const scopeMap: Record<string, string[]> = {
        google: ['profile', 'email'],
        github: ['user:email'],
        facebook: ['email', 'public_profile'],
    };
    passport.authenticate(provider, { session: false, scope: scopeMap[provider] ?? [] })(req, res, next);
}
export async function githubTokenExchange(req: Request, res: Response) {
    const { code, redirect_uri } = req.body ?? {};  // Express 5: no JSON body leaves req.body undefined
    if (!code) return res.status(400).json({ error: 'Missing code' });
    try {
        const paramObj: Record<string, string> = {
            client_id: config.oauth.github.clientId,
            client_secret: config.oauth.github.clientSecret,
            code,
        };
        if (redirect_uri) paramObj.redirect_uri = redirect_uri;
        const params = new URLSearchParams(paramObj);
        const tokenRes = await fetch(`https://github.com/login/oauth/access_token?${params}`, {
            method: 'POST',
            headers: { Accept: 'application/json' },
        });
        const tokenData = await tokenRes.json() as any;
        if (tokenData.error) {
            return res.status(400).json({ error: tokenData.error_description || tokenData.error });
        }
        const access_token = tokenData.access_token;
        const [userRes, emailsRes] = await Promise.all([
            fetch('https://api.github.com/user', {
                headers: { Authorization: `Bearer ${access_token}`, Accept: 'application/json' },
            }),
            fetch('https://api.github.com/user/emails', {
                headers: { Authorization: `Bearer ${access_token}`, Accept: 'application/json' },
            }),
        ]);
        const ghUser = await userRes.json() as any;
        const emails = await emailsRes.json() as any[];
        const primaryEmail = (Array.isArray(emails) ? emails.find((e: any) => e.primary)?.email : null) || ghUser.email;
        return res.json({ access_token, user: ghUser, primaryEmail });
    } catch (err: any) {
        return res.status(500).json({ error: err.message || 'Token exchange failed' });
    }
}