import { defineConfig } from 'vitest/config';
export default defineConfig({
    test: {
        include: ['tests/**/*.test.ts'],
        fileParallelism: false,
        testTimeout: 60_000,
        hookTimeout: 60_000,
        // Tests use their own in-memory data, never the copies of a local .env's own database
        env: { OWN_DATABASE: 'off' },
    },
});