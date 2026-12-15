import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
const CSRF_SECRET = config.jwtSecret + '_csrf';
const CSRF_HEADER = 'x-csrf-token';
const CSRF_TTL = '1h';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PROTECTED_OPERATIONS = new Set(['Login', 'Register', 'loginWithProvider']);
export function issueCsrfToken(_req: Request, res: Response) {
    const token = jwt.sign({ csrf: true }, CSRF_SECRET, { expiresIn: CSRF_TTL });
    res.json({ token });
}
export function csrfMiddleware(req: Request, res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method)) return next();
    const body = req.body;
    if (body?.query) {
        const isMutation = /^\s*mutation\b/i.test(body.query);
        if (!isMutation) return next();
        const operationMatch = body.query.match(/mutation\s+(\w+)/i);
        const operationName = operationMatch?.[1] ?? body.operationName ?? '';
        if (!PROTECTED_OPERATIONS.has(operationName)) return next();
    } else {
        return next();
    }
    const token = req.headers[CSRF_HEADER] as string | undefined;
    if (!token) {
        return res.status(403).json({ errors: [{ message: 'CSRF token missing' }] });
    }
    try {
        jwt.verify(token, CSRF_SECRET);
        next();
    } catch {
        return res.status(403).json({ errors: [{ message: 'CSRF token invalid or expired' }] });
    }
}