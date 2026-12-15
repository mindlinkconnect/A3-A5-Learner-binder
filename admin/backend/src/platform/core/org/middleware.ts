import { NextFunction, Request, Response } from 'express';
import { OrgContext, runWithOrgContext } from './context.js';
export function orgContextMiddleware(_req: Request, _res: Response, next: NextFunction) {
    const store: OrgContext = { companyId: null, branchId: null, userId: null };
    runWithOrgContext(store, () => next());
}