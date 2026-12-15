import passport from 'passport';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as FacebookStrategy } from 'passport-facebook';
import prisma from '../platform/lib/prisma.js';
import { config } from '../platform/config/index.js';
import { sessionVerifyOptions } from '../platform/lib/session-token.js';
passport.use(
    new JwtStrategy(
        {
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ...sessionVerifyOptions,
        },
        async (jwt_payload, done) => {
            try {
                const user = await prisma.user.findUnique({ where: { id: jwt_payload.id } });
                return user ? done(null, user) : done(null, false);
            } catch (err) {
                return done(err, false);
            }
        }
    )
);
async function handleOAuthProfile(
    provider: 'google' | 'github' | 'facebook',
    providerId: string,
    profile: {
        email: string;
        firstName: string;
        lastName: string;
        avatarUrl?: string;
        bio?: string;
        location?: string;
        company?: string;
        blog?: string;
    },
    accessToken: string,
    done: (err: any, user?: any) => void
) {
    try {
        const existing = await prisma.oAuthAccount.findUnique({
            where: { provider_provider_id: { provider, provider_id: providerId } },
            include: { user: true },
        });
        let user: any;
        if (existing) {
            await prisma.oAuthAccount.update({
                where: { id: existing.id },
                data: { access_token: accessToken },
            });
            user = existing.user;
        } else {
            let dbUser = await prisma.user.findUnique({ where: { email: profile.email } });
            if (!dbUser) {
                dbUser = await prisma.user.create({
                    data: {
                        email: profile.email,
                        username: `${profile.email.split('@')[0]}_${provider}`,
                        first_name: profile.firstName,
                        last_name: profile.lastName,
                        profile_image_path: profile.avatarUrl,
                        bio: profile.bio,
                        location: profile.location,
                        company: profile.company,
                        blog: profile.blog,
                        email_verified: true,
                    },
                });
            } else {
                dbUser = await prisma.user.update({
                    where: { id: dbUser.id },
                    data: {
                        profile_image_path: profile.avatarUrl ?? dbUser.profile_image_path,
                        bio: profile.bio ?? dbUser.bio,
                        location: profile.location ?? dbUser.location,
                        company: profile.company ?? dbUser.company,
                        blog: profile.blog ?? dbUser.blog,
                    },
                });
            }
            await prisma.oAuthAccount.create({
                data: { user_id: dbUser.id, provider, provider_id: providerId, access_token: accessToken },
            });
            user = dbUser;
        }
        return done(null, { user });
    } catch (err) {
        return done(err);
    }
}
if (config.oauth.google.clientId) {
    passport.use(
        new GoogleStrategy(
            {
                clientID: config.oauth.google.clientId,
                clientSecret: config.oauth.google.clientSecret,
                callbackURL: '/auth/google/callback',
                scope: ['profile', 'email'],
            },
            async (accessToken, _refreshToken, profile, done) => {
                const email =
                    profile.emails?.[0]?.value ?? `${profile.id}@google.com`;
                await handleOAuthProfile(
                    'google',
                    profile.id,
                    {
                        email,
                        firstName: profile.name?.givenName ?? '',
                        lastName: profile.name?.familyName ?? '',
                        avatarUrl: profile.photos?.[0]?.value,
                    },
                    accessToken,
                    done
                );
            }
        )
    );
}
if (config.oauth.github.clientId) {
    passport.use(
        new GitHubStrategy(
            {
                clientID: config.oauth.github.clientId,
                clientSecret: config.oauth.github.clientSecret,
                callbackURL: '/auth/github/callback',
                scope: ['user:email'],
            },
            async (accessToken: string, _refreshToken: string, profile: any, done: any) => {
                const email =
                    profile.emails?.[0]?.value ?? `${profile.id}@github.com`;
                const [firstName, ...rest] = (profile.displayName || profile.username || '').split(' ');
                await handleOAuthProfile(
                    'github',
                    String(profile.id),
                    {
                        email,
                        firstName,
                        lastName: rest.join(' '),
                        avatarUrl: profile.photos?.[0]?.value,
                        bio: profile._json?.bio,
                        location: profile._json?.location,
                        company: profile._json?.company,
                        blog: profile._json?.blog,
                    },
                    accessToken,
                    done
                );
            }
        )
    );
}
if (config.oauth.facebook.clientId) {
    passport.use(
        new FacebookStrategy(
            {
                clientID: config.oauth.facebook.clientId,
                clientSecret: config.oauth.facebook.clientSecret,
                callbackURL: '/auth/facebook/callback',
                profileFields: ['id', 'emails', 'name', 'picture.type(large)'],
            },
            async (accessToken: string, _refreshToken: string, profile: any, done: any) => {
                const email =
                    profile.emails?.[0]?.value ?? `${profile.id}@facebook.com`;
                await handleOAuthProfile(
                    'facebook',
                    String(profile.id),
                    {
                        email,
                        firstName: profile.name?.givenName ?? '',
                        lastName: profile.name?.familyName ?? '',
                        avatarUrl: profile.photos?.[0]?.value,
                    },
                    accessToken,
                    done
                );
            }
        )
    );
}
export default passport;
