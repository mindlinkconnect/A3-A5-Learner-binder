import dotenv from 'dotenv';
import path from 'path';
const envPath = path.resolve(process.cwd(), '.env');
dotenv.config({ path: envPath });
const getEnv = (key: string, defaultValue: string = ''): string => {
    const value = process.env[key];
    if (!value) return defaultValue;
    const trimmed = value.trim();
    return trimmed === '' ? defaultValue : trimmed;
};
const parseMysqlUrl = (url: string): { host: string; port: number; user: string; password: string; database: string } | null => {
    try {
        const match = url.match(/^mysql:\/\/([^:]+):([^@]+)@([^:]+):(\d+)\/(.+)$/);
        if (match) {
            return {
                user: match[1],
                password: match[2],
                host: match[3],
                port: parseInt(match[4], 10),
                database: match[5],
            };
        }
    } catch (error) {
    }
    return null;
};
const getDbEnv = (dbKey: string, mysqlKey: string, defaultValue: string = ''): string => {
    return getEnv(dbKey) || getEnv(mysqlKey) || defaultValue;
};
const getDbPort = (): number => {
    const dbPort = process.env.DB_PORT;
    const mysqlPort = process.env.MYSQLPORT;
    const port = dbPort || mysqlPort;
    return port ? parseInt(port, 10) : 3306;
};
const mysqlUrl = process.env.MYSQL_URL || process.env.MYSQL_PUBLIC_URL || process.env.DATABASE_URL;
const parsedUrl = mysqlUrl ? parseMysqlUrl(mysqlUrl) : null;
const dbPassword = parsedUrl?.password || getEnv('DB_PASSWORD') || getEnv('MYSQLPASSWORD') || getEnv('MYSQL_ROOT_PASSWORD') || '';
if (!dbPassword) {
    console.warn('⚠️  WARNING: Database password is not set in environment variables');
    console.warn(`   Checked .env file at: ${envPath}`);
    console.warn(`   Looking for: MYSQL_URL, DB_PASSWORD, MYSQLPASSWORD, or MYSQL_ROOT_PASSWORD`);
}
const normalizeUrl = (url: string): string => {
    return url.trim().replace(/\/+$/, '');
};
const jwtSecret = getEnv('JWT_SECRET');
if (!jwtSecret) {
    if (getEnv('NODE_ENV') === 'production') {
        throw new Error(
            'JWT_SECRET is not set. Refusing to start in production with the built-in development secret — set JWT_SECRET in the environment.'
        );
    }
    console.warn('⚠️  WARNING: JWT_SECRET is not set — falling back to an insecure development-only secret');
}
function parseTrustProxy(value: string | undefined): boolean | number | string {
    if (!value || value === 'false') return false;
    if (value === 'true') return true;
    return /^\d+$/.test(value) ? parseInt(value, 10) : value;
}
export const config = {
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 4000,
    nodeEnv: process.env.NODE_ENV || 'development',
    subdomainOffset: process.env.SUBDOMAIN_OFFSET ? parseInt(process.env.SUBDOMAIN_OFFSET, 10) : 1,
    // Express 'trust proxy': which hops may set X-Forwarded-For. Unset = trust none (use the socket address).
    // Behind a reverse proxy set e.g. TRUST_PROXY=1 (one hop), "loopback", or a CIDR list.
    trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
    // App URLs on this machine or a private network (fnb.localhost, 10.x…): allowed outside production, where MCP and the
    // apps share a machine. In production only with ALLOW_PRIVATE_APP_URLS=true (MCP hosted inside the customers' network).
    allowPrivateAppUrls: process.env.ALLOW_PRIVATE_APP_URLS ? process.env.ALLOW_PRIVATE_APP_URLS === 'true' : (process.env.NODE_ENV || 'development') !== 'production',
    jwtSecret: jwtSecret || 'your-secret-key-change-in-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    corsOrigin: (process.env.CORS_ORIGIN || '').split(',').map((origin) => normalizeUrl(origin)),
    // Shop-network mode: the web app is opened by the PC's private address (http://192.168.1.20:4321), which can change
    // when the router hands out a new one, so any private-network origin is accepted.
    corsAllowLan: process.env.CORS_ALLOW_LAN === 'true',
    // Long-term memory service (graphiti/docker-compose.yml); unset = long-term memory off.
    graphiti: {
        url: (process.env.GRAPHITI_URL || '').replace(/\/+$/, ''),
        secret: process.env.GRAPHITI_SECRET || '',
    },
    // Header search index (src/lib/search.ts); unset = search queries the database directly.
    // Local: docker compose -f elasticsearch/docker-compose.yml up -d, then ELASTICSEARCH_URL=http://127.0.0.1:9200
    elasticsearch: {
        url: (process.env.ELASTICSEARCH_URL || '').replace(/\/+$/, ''),
        apiKey: process.env.ELASTICSEARCH_API_KEY || '',
        index: process.env.ELASTICSEARCH_INDEX || 'global_search',
        syncSeconds: Number(process.env.ELASTICSEARCH_SYNC_SECONDS) || 60,
    },
    // Speech-to-text for browsers without their own (src/lib/whisper.ts); unset = voice input only where the browser has it.
    // Local: docker compose -f whisper/docker-compose.yml up -d, then WHISPER_URL=http://127.0.0.1:9999
    whisper: {
        url: (process.env.WHISPER_URL || '').replace(/\/+$/, ''),
    },
    // Files kept on disk under STORAGE_DIR (clock-in snapshots, product photos, and private files in src/lib/private-files.ts).
    // Private files are encrypted with FILES_KEY (32 random bytes, base64: openssl rand -base64 32); THERAPY_FILES_KEY is
    // still read so an existing key keeps working. Losing the key loses the files: back it up with the database.
    // CLAMAV_URL (host:port of clamd, clamav/docker-compose.yml) scans every upload; unset = stored as "not scanned".
    // The Binder mobile app (#93 update required, binder/devices.ts appVersionRoute). BINDER_APP_MIN_VERSION (e.g. 1.2.0):
    // older installs see "Update required by BINDER_APP_UPDATE_BY" (a date), then can't be used after it; unset = no check.
    // BINDER_APP_STORE_IOS / BINDER_APP_STORE_ANDROID are the store links the Update button opens.
    binderApp: {
        minVersion: process.env.BINDER_APP_MIN_VERSION || null,
        updateBy: process.env.BINDER_APP_UPDATE_BY || null,
        storeIos: process.env.BINDER_APP_STORE_IOS || null,
        storeAndroid: process.env.BINDER_APP_STORE_ANDROID || null,
    },
    storage: {
        dir: process.env.STORAGE_DIR || 'data/storage',
        key: process.env.FILES_KEY || process.env.THERAPY_FILES_KEY || '',
        clamav: process.env.CLAMAV_URL || '',
    },
    db: {
        host: parsedUrl?.host || getDbEnv('DB_HOST', 'MYSQLHOST', 'localhost'),
        port: parsedUrl?.port || getDbPort(),
        user: parsedUrl?.user || getDbEnv('DB_USER', 'MYSQLUSER', 'root'),
        password: dbPassword,
        database: parsedUrl?.database || getDbEnv('DB_NAME', 'MYSQLDATABASE') || getDbEnv('DB_NAME', 'MYSQL_DATABASE', 'mldb'),
    },
    mailer: {
        provider: (process.env.MAILER_PROVIDER || 'resend') as 'resend' | 'smtp',
        resendApiKey: process.env.RESEND_API_KEY || '',
        gmailEmail: process.env.GMAIL_EMAIL || '',
        gmailPassword: process.env.GMAIL_APP_PASSWORD || '',
        defaultFrom: process.env.MAILER_FROM_EMAIL ||
            ((process.env.MAILER_PROVIDER || 'resend') === 'resend' ? 'onboarding@resend.dev' : 'noreply@example.com'),
    },
    // Plans bought on /mcp/plan (src/modules/proxy/billing.ts); unset = plans can't be bought.
    stripe: {
        secretKey: process.env.STRIPE_SECRET_KEY || '',
        webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    },
    // Recruiting (core/linkedin/client.ts): shares job postings to the connected member's feed; unset = sharing off.
    // The redirect URI must be registered in the LinkedIn app and point at this server's /linkedin/callback.
    linkedin: {
        clientId: getEnv('LINKEDIN_CLIENT_ID'),
        clientSecret: getEnv('LINKEDIN_CLIENT_SECRET'),
        redirectUri: getEnv('LINKEDIN_REDIRECT_URI', `http://localhost:${process.env.PORT || 4000}/linkedin/callback`),
        frontendUrl: getEnv('LINKEDIN_FRONTEND_URL'),
    },
    paymaya: {
        publicKey: process.env.PAYMAYA_PUBLIC_KEY || '',
        secretKey: process.env.PAYMAYA_SECRET_KEY || '',
        environment: process.env.PAYMAYA_ENVIRONMENT || 'sandbox',
    },
    oauth: {
        google: {
            clientId: getEnv('GOOGLE_CLIENT_ID'),
            clientSecret: getEnv('GOOGLE_CLIENT_SECRET'),
        },
        github: {
            clientId: getEnv('GITHUB_CLIENT_ID'),
            clientSecret: getEnv('GITHUB_CLIENT_SECRET'),
        },
        facebook: {
            clientId: getEnv('FACEBOOK_CLIENT_ID'),
            clientSecret: getEnv('FACEBOOK_CLIENT_SECRET'),
        },
        apple: {
            clientId: getEnv('APPLE_CLIENT_ID'),
            clientSecret: getEnv('APPLE_CLIENT_SECRET'),
        },
    },
};
