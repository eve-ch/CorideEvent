import {
    defineConfig,
    devices,
} from '@playwright/test';

export default defineConfig({
    testDir: './tests/playwright',
    /*
     * SQLite-databasen delas av testerna.
     * Därför körs ett test åt gången.
     */
    workers: 1,

    use: {
        baseURL: 'http://127.0.0.1:3000',
    },

    webServer: {
        command: 'npx prisma migrate reset --force ' +
            '&& npm run setup-account ' +
            '&& npm run build ' +
            '&& npm start',
        url: 'http://127.0.0.1:3000',
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
            NODE_ENV: 'playwright',
            PORT: '3000',
            DATABASE_URL: 'file:./playwright.db',
            SESSION_SECRET: 'playwright-only-session-secret',
            ACCESS_TOKEN_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
            LOCAL_ACCESS_LINKS: 'true',
        },
    },

    projects: [
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
            },
        },
    ],
});