import type { Request, Response, NextFunction } from 'express';
import client from 'prom-client';
import responseTime from 'response-time';
import rateLimit from 'express-rate-limit';
import { okToken } from '../core/replica/index.js';
export const register = new client.Registry();
client.collectDefaultMetrics({ register });
export const httpRequestDurationMicroseconds = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'code'],
    buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
});
register.registerMetric(httpRequestDurationMicroseconds);
export const suspiciousIpsBlockedTotal = new client.Counter({
    name: 'suspicious_ips_blocked_total',
    help: 'Total number of times a suspicious IP was blocked',
    labelNames: ['ip']
});
register.registerMetric(suspiciousIpsBlockedTotal);
export const metricsMiddleware = responseTime((req: Request, res: Response, time: number) => {
    if (req.path !== '/metrics') {
        httpRequestDurationMicroseconds
            .labels(req.method, req.route ? req.route.path : req.path, res.statusCode.toString())
            .observe(time / 1000);
    }
});
export const ipBlockController = rateLimit({
    windowMs: 10 * 1000, 
    max: 50,              
    standardHeaders: true,
    legacyHeaders: false,
    // The apps' own calls (copies, requests to an owner) all come from one address: the service key, not the IP, admits them
    skip: (req: Request) => okToken(req.get('x-service-token')),
    handler: (req: Request, res: Response, next: NextFunction) => {
        const ip = req.ip || req.connection.remoteAddress || 'unknown';
        suspiciousIpsBlockedTotal.labels(ip).inc();
        res.status(429).json({ error: 'Rate limit exceeded. Try again in 10 seconds.' });
    },
});
export const metricsRoute = async (req: Request, res: Response) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
};