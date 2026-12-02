import {
    defineConfig,
    devices,
} from '@playwright/test';

export default defineConfig({
    testDir: './playwright-tests',

    /*
     * SQLite-databasen delas av testerna.
     * Därför körs ett test åt gången.
     */
    workers: 1,

    use: {
        baseURL: 'http://127.0.0.1:3000',
    },

    webServer: {
        command: 'npm run build && npm start',
        url: 'http://127.0.0.1:3000',
        reuseExistingServer: true,
        timeout: 120_000,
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