import { config } from "../config/index.js";
// http(s)://10.x.x.x, 172.16–31.x.x, 192.168.x.x (with any port): addresses only reachable inside the shop's own network
export function isPrivateNetworkOrigin(origin: string): boolean {
    const m = origin.match(/^https?:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(:\d+)?$/);
    if (!m) return false;
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (m.slice(1, 5).some((n) => Number(n) > 255)) return false;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
export const corsOptions = {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
        if (!origin) return callback(null, true);
        if (config.nodeEnv !== 'production') {
            if (origin.match(/^https?:\/\/([a-z0-9-]+\.)*localhost(:\d+)?$/) ||
                origin.match(/^https?:\/\/([a-z0-9-]+\.)*workstation\.test(:\d+)?$/)) {
                return callback(null, true);
            }
        }
        if (config.corsAllowLan && isPrivateNetworkOrigin(origin)) {
            return callback(null, true);
        }
        if (config.corsOrigin.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'x-company-id', 'x-branch-id'],
    exposedHeaders: ['Content-Disposition'],
};