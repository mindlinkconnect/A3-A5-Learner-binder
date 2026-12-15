/**
 * One app's server (docs/SERVICES-PLAN.md): the same security every app shares (helmet, CORS, CSRF, sign-in check,
 * company and team scope, page and team guards, health, metrics), around that app's own schema, routes and jobs.
 * Sign-in itself happens only in the Admin app: an app server holds SESSION_PUBLIC_KEY, never the private key.
 */
import express, { Router, type Express } from 'express';
import cookieParser from 'cookie-parser';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { mergeTypeDefs, mergeResolvers } from '@graphql-tools/merge';
import { WebSocketServer } from 'ws';
import { useServer } from 'graphql-ws/use/ws';
import { GraphQLError, getOperationAST, parse, type DocumentNode } from 'graphql';
import prisma, { useAppClient } from './lib/prisma.js';
import { config } from './config/index.js';
import { corsOptions } from './lib/cors.js';
import { issueCsrfToken, csrfMiddleware } from './lib/csrf.js';
import { sessionClaims } from './lib/graphql-context.js';
import { liveSession } from './core/auth/security.js';
import { jsonScalar } from './lib/json-scalar.js';
import { ipBlockController, metricsMiddleware, metricsRoute } from './lib/monitoring.js';
import { createGraphQLRouter } from './rest/routes/graphql.route.js';
import { branchGuardPlugin } from './core/org/branch-guard.js';
import { pageGuardPlugin } from './core/org/page-guard.js';
import { setBranchScopedMutations } from './core/org/branch-scope.js';
import { eventBus } from './core/events/bus.js';
import { setUploadUrlPrefix } from './lib/private-files.js';
import { announceChanges, replicaRoute, startCopies } from './core/replica/index.js';
import { answerRequests, thisApp, type Handler } from './core/requests/index.js';

/** The root types and the JSON scalar an app's schema extends (`extend type Query`). Admin brings its own. */
const BASE_TYPEDEFS = `scalar JSON
type Query { service: String! }
type Mutation { service: String! }`;

export interface ServiceDef {
    /** The app's domain: admin, binder, pos, ... */
    name: string;
    port?: number;
    typeDefs: Array<string | DocumentNode>;
    resolvers: Record<string, any>[];
    /** False for Admin, whose identity schema defines Query, Mutation and JSON itself. */
    baseSchema?: boolean;
    /** Mutations that act inside one team (they need a team picked). */
    branchScopedMutations?: Iterable<string>;
    /** Bodies a route must see as sent (signed bytes): path -> size limit. */
    rawBodies?: Record<string, string>;
    /** JSON bodies bigger than the default: path -> size limit. */
    jsonBodies?: Record<string, string>;
    /** Paths browsers on any site call (a token is the credential): any origin, without cookies. */
    anyOrigin?: (path: string) => boolean;
    /** Runs on the HTTP server before it listens: e.g. MCP's support-chat socket. */
    attach?: (server: http.Server) => void;
    /** Runs before the routes: e.g. Admin's passport.initialize(). */
    setup?: (app: Express) => void;
    /** Routes whose credential is a token in the link or a device key, so no CSRF check. */
    publicRoutes?: (router: Router) => void;
    /** Signed-in routes, after the CSRF check. */
    routes?: (router: Router) => void;
    /** Timed jobs (each one guards itself with onlyOne when several servers run). */
    jobs?: Array<() => void>;
    /** The app's own Prisma client, on its own database (OWN_DATABASE=on): the shared code then uses it too. */
    prisma?: unknown;
    /** What this app does for the others, by operation name (askOwner): writes to its own data. */
    answers?: Record<string, Handler>;
}

export async function startService(def: ServiceDef) {
    thisApp.name = def.name;
    if (def.prisma) useAppClient(def.prisma);
    setBranchScopedMutations(new Set(def.branchScopedMutations ?? []));
    // GATEWAY_PREFIX=/<app> when the server sits behind the gateway (caddy/Caddyfile.services).
    setUploadUrlPrefix(process.env.GATEWAY_PREFIX ?? '');
    const app = express();
    const httpServer = http.createServer(app);
    def.attach?.(httpServer);
    app.set('subdomain offset', config.subdomainOffset);
    app.set('trust proxy', config.trustProxy);
    const schema = makeExecutableSchema({
        typeDefs: mergeTypeDefs(def.baseSchema === false ? def.typeDefs : [BASE_TYPEDEFS, ...def.typeDefs]),
        resolvers: mergeResolvers(def.baseSchema === false ? def.resolvers
            : [{ JSON: jsonScalar, Query: { service: () => def.name }, Mutation: { service: () => def.name } }, ...def.resolvers]),
    });
    const wsServer = new WebSocketServer({ noServer: true });
    const serverCleanup = useServer({
        schema,
        // Subscriptions only: the page and team guards and CSRF never see this socket.
        onSubscribe: (_ctx, _id, payload) => {
            let operation;
            try { operation = getOperationAST(parse(payload.query), payload.operationName); } catch { return; }
            if (operation?.operation !== 'subscription') return [new GraphQLError('Only subscriptions run over WebSocket; send queries and mutations over HTTP.')];
        },
        context: async (ctx) => {
            const params = (ctx.connectionParams ?? {}) as Record<string, unknown>;
            const auth = String(params.Authorization ?? params.authorization ?? '');
            const headerToken = auth.startsWith('Bearer ') ? auth.slice(7) : auth || undefined;
            const cookieHeader = (ctx.extra as any)?.request?.headers?.cookie as string | undefined;
            const cookieToken = cookieHeader?.match(/(?:^|;\s*)auth_token=([^;]+)/)?.[1];
            const claims = sessionClaims(headerToken || (cookieToken ? decodeURIComponent(cookieToken) : ''));
            const user = (await liveSession(claims)) ? await prisma.user.findUnique({ where: { id: claims!.id } }) : null;
            return { user };
        },
    }, wsServer);
    httpServer.on('upgrade', (req, socket, head) => {
        if (new URL(req.url || '', `http://${req.headers.host}`).pathname === '/graphql') {
            wsServer.handleUpgrade(req, socket, head, (ws) => wsServer.emit('connection', ws, req));
        }
    });
    const apollo = new ApolloServer({
        schema,
        plugins: [
            ApolloServerPluginDrainHttpServer({ httpServer }),
            pageGuardPlugin,
            branchGuardPlugin,
            { async serverWillStart() { return { async drainServer() { await serverCleanup.dispose(); } }; } },
        ],
    });
    await apollo.start();

    app.use(helmet({ contentSecurityPolicy: config.nodeEnv === 'production' ? undefined : false }));
    app.use(cors((req, cb) => cb(null, def.anyOrigin?.(req.path) ? { origin: '*' } : corsOptions)));
    app.use('/graphql', express.json({ limit: '20mb' }));
    for (const [p, limit] of Object.entries(def.jsonBodies ?? {})) app.use(p, express.json({ limit }));
    for (const [p, limit] of Object.entries(def.rawBodies ?? {})) app.use(p, express.raw({ type: () => true, limit }));
    app.use(express.json());
    app.use(cookieParser());
    def.setup?.(app);
    // 503 when the database is gone, so Docker / a load balancer stops sending traffic here.
    app.get('/health', async (_req, res) => {
        try { await prisma.$queryRaw`SELECT 1`; res.json({ status: 'ok', service: def.name }); }
        catch { res.status(503).json({ status: 'database unreachable', service: def.name }); }
    });
    app.use(ipBlockController);
    app.use(metricsMiddleware);
    app.get('/metrics', metricsRoute);
    // The rows of this app's tables that other apps copy; only with the service key (docs/DATABASE-SPLIT-PLAN.md)
    app.use(replicaRoute(def.name));
    app.use(answerRequests(def.name, def.answers ?? {}));
    const router = Router();
    router.get('/csrf-token', issueCsrfToken);
    def.publicRoutes?.(router);
    router.use(csrfMiddleware);
    def.routes?.(router);
    router.use(createGraphQLRouter(apollo));
    app.use(router);

    for (const job of def.jobs ?? []) job();
    // Writes to this app's tables that other apps copy are announced; with its own database, it keeps its copies.
    announceChanges(def.name);
    // Admin hosts the shared database: it keeps there the copies addressed to it (finance's settings) for every app on it
    if (process.env.OWN_DATABASE === 'on') console.log(`${def.name}: keeping copies of ${startCopies(def.name).join(', ')}`);
    // Events published by any app's server reach this app's handlers through the domain_events table.
    await eventBus.startRelay(def.name);
    const port = def.port ?? config.port;
    await new Promise<void>((resolve) => httpServer.listen(port, resolve));
    console.log(`${def.name}: http://localhost:${port}/graphql`);
    return { app, httpServer, apollo };
}
