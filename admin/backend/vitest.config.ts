import { defineConfig } from 'vitest/config';
export default defineConfig({
    test: {
        include: ['tests/**/*.test.ts'],
        fileParallelism: false,
        testTimeout: 60_000,
        hookTimeout: 60_000,
        // Tests keep events in the app's own database, whatever the local .env says (dotenv keeps a value already set).
        env: { EVENTS_DATABASE_URL: '' },
    },
});