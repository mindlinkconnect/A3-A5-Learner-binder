// The Binder app (docs/SERVICES-PLAN.md): learners, evidence, plans, family and safeguarding. People sign in at the
// Admin app; this server only checks that sign-in (SESSION_PUBLIC_KEY) and serves the Binder.
import 'dotenv/config';
import { startService } from '@tracker/platform/server.js';
import { db } from './db.js';
import { uploadRoute as privateUpload } from '@tracker/platform/lib/private-files.js';
import { orgContextMiddleware } from '@tracker/platform/core/org/middleware.js';
import { binderTypeDefs } from './modules/binder/typeDefs.js';
import { binderResolvers } from './modules/binder/resolvers.js';
import { binderCountsExport, binderAuditExport } from './modules/binder/exports.js';
import { ceFileRoute } from './modules/binder/ce.js';
import { kidLimiter, kidInfoRoute, kidCheckinRoute, kidGoalRoute, kidPeerRoute, kidEndRoute } from './modules/binder/voice.js';
import { deviceLimiter, deviceCheckRoute, deviceWipedRoute, appVersionRoute } from './modules/binder/devices.js';
import { downloadRoute as binderFileDownload } from './modules/binder/evidence.js';
import { calendarFeedRoute } from './modules/binder/family.js';
import { formPdfRoute } from './modules/binder/forms.js';
import { mlcatLimiter, resultRoute as mlcatResultRoute } from './modules/binder/mlcat.js';
import { startFlagWatch } from './modules/binder/safeguarding.js';
import { startMoveWatch } from './modules/binder/enrollment.js';
import { startReminderWatch } from './modules/binder/prefs.js';
import { startRetentionWatch } from './modules/binder/retention.js';

await startService({
    prisma: db,
    name: 'binder',
    port: Number(process.env.PORT ?? 4002),
    typeDefs: [binderTypeDefs],
    resolvers: [binderResolvers],
    // MLCAT signs the exact bytes it sends (modules/binder/mlcat.ts).
    rawBodies: { '/mlcat': '256kb' },
    publicRoutes: (r) => {
        // Kid mode on a class tablet: the Kid mode token (Bearer) is the only credential.
        r.get('/kid/info', kidLimiter, kidInfoRoute);
        r.post('/kid/checkin', kidLimiter, kidCheckinRoute);
        r.post('/kid/goal', kidLimiter, kidGoalRoute);
        r.post('/kid/peer', kidLimiter, kidPeerRoute);
        r.post('/kid/end', kidLimiter, kidEndRoute);
        // The mobile app asks whether it must wipe itself: its device id and secret are the credential.
        r.post('/binder-device/check', deviceLimiter, deviceCheckRoute);
        r.post('/binder-device/wiped', deviceLimiter, deviceWipedRoute);
        r.get('/binder-app/version', deviceLimiter, appVersionRoute);
        // One-time upload codes and signed, expiring download links, issued after the access check.
        r.post('/files/upload/:code', privateUpload);
        r.get('/binder-files/:id', binderFileDownload);
        r.get('/binder-calendar/:token', deviceLimiter, calendarFeedRoute);
        r.get('/binder-form-pdf/:id', deviceLimiter, formPdfRoute);
        r.get('/binder-ce-files/:id', ceFileRoute);
        // MLCAT results, service to service: a registered key, HMAC over the exact bytes, a fresh timestamp.
        r.post('/mlcat/results', mlcatLimiter, mlcatResultRoute);
    },
    routes: (r) => {
        r.get('/binder-exports/counts', orgContextMiddleware, binderCountsExport);
        r.get('/binder-exports/audit', orgContextMiddleware, binderAuditExport);
    },
    // Safety flags past the hour, class moves, reminders, records past the school's retention periods.
    jobs: [startFlagWatch, startMoveWatch, startReminderWatch, startRetentionWatch],
});
