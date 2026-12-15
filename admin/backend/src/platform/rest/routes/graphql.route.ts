import { Router } from 'express';
import { expressMiddleware } from '@as-integrations/express5';
import cors from 'cors';
import { corsOptions } from '../../lib/cors.js';
import { buildGraphQLContext } from '../../lib/graphql-context.js';
import { orgContextMiddleware } from '../../core/org/middleware.js';
export function createGraphQLRouter(apolloServer: any) {
    const router = Router();
    router.use(
        '/graphql',
        cors(corsOptions),
        orgContextMiddleware,
        expressMiddleware(apolloServer, { context: buildGraphQLContext })
    );
    return router;
}