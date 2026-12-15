import { requireRank, j, Ctx } from '../_shared.js';
import { requireCompanyId } from '../../core/tenancy/context.js';
import { assertPathAccess } from '../../core/org/page-guard.js';
import * as engine from './engine.js';
import { APPS, type App } from './jobs.js';
// Each app's AI worker page (/pos/ai-worker, /inventory/ai-worker, /human_resources/ai-worker, /finance/ai-worker,
// /sales/ai-worker): the query and mutations take the app, and check that app's page, not just any of them.
const page = (app: string) => { if (!(app in APPS)) throw new Error('Unknown app'); return APPS[app as App].page; };
export const aiWorkerTypeDefs = `
  extend type Query {
    "An app's AI worker: on/off, who it runs as, its jobs and their hours, the last runs"
    aiWorker(app: String!): JSON!
  }
  extend type Mutation {
    "Turns an app's AI worker on or off, sets who it runs as, AI write-ups, and each job's on/off and hour"
    saveAiWorker(app: String!, settings: JSON!): JSON!
    "Runs one job now (a test); its result is kept and sent like a scheduled one"
    runAiWorkerJob(app: String!, job: String!): JSON!
  }
`;
export const aiWorkerResolvers = {
    Query: {
        aiWorker: async (_: unknown, { app }: any, ctx: Ctx) => { await assertPathAccess(requireRank(ctx, 50), [page(app)], 'read'); return engine.workerView(requireCompanyId(), app); },
    },
    Mutation: {
        saveAiWorker: async (_: unknown, { app, settings }: any, ctx: Ctx) => { const u = requireRank(ctx, 80); await assertPathAccess(u, [page(app)], 'update'); return engine.saveWorker(u, requireCompanyId(), app, settings ?? {}); },
        runAiWorkerJob: async (_: unknown, { app, job }: any, ctx: Ctx) => { const u = requireRank(ctx, 80); await assertPathAccess(u, [page(app)], 'update'); return j(engine.runJob(requireCompanyId(), app, job, 'manual')); },
    },
};
