// The Admin app (docs/SERVICES-PLAN.md): the only place people sign in (password, 2FA, Google / GitHub / Facebook),
// and where users, roles, permissions, companies and account security are managed. It alone holds
// SESSION_PRIVATE_KEY; every other app only checks its sign-ins with SESSION_PUBLIC_KEY.
import 'dotenv/config';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { startService } from './platform/server.js';
import { uploadRoute as privateUpload } from './platform/lib/private-files.js';
import { photoRoute } from './platform/core/auth/profile-photo.js';
import passport from './config/passport.js';
import typeDefs from './graphql/typeDefs.js';
import resolvers from './graphql/resolvers.js';
import { startSearchSync } from './platform/lib/search.js';
import { answers } from './answers.js';
import { moduleTypeDefs, moduleResolvers, branchScopedMutations } from './modules/index.js';
import authRouter from './rest/routes/auth.route.js';

const photoLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => ipKeyGenerator(req.ip ?? '') });

await startService({
    name: 'admin',
    port: Number(process.env.PORT ?? 4001),
    baseSchema: false,
    typeDefs: [typeDefs, ...moduleTypeDefs],
    resolvers: [resolvers as any, ...moduleResolvers],
    branchScopedMutations,
    setup: (app) => { app.use(passport.initialize()); },
    publicRoutes: (r) => {
        r.use('/auth', authRouter);
        // A one-time code from startProfilePhotoUpload is the upload's credential; a signed, expiring link the photo's.
        r.post('/files/upload/:code', privateUpload);
        r.get('/profile-photo/:userId', photoLimiter, photoRoute);
    },
    // Keeps the global search index in step with the database.
    jobs: [startSearchSync],
    // Apps on their own database send their notifications through Admin, which holds the table and the live socket.
    answers,
});
