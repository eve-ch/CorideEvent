import {test, expect,} from '@playwright/test';
import {hour, day, loginAsOrganizer,} from './helpers';

function formatDateForInput(date: Date): string {
    const dateDay = String(
        date.getDate()
    ).padStart(2, '0');

    const month = String(
        date.getMonth() + 1
    ).padStart(2, '0');

    const year = date.getFullYear();

    return `${dateDay}/${month}/${year}`;
}

function formatTimeForInput(date: Date): string {
    const hours = String(
        date.getHours()
    ).padStart(2, '0');

    const minutes = String(
        date.getMinutes()
    ).padStart(2, '0');

    return `${hours}:${minutes}`;
}

test('[ID: E2E-T1, Krav: 3.1.1, 3.1.2, 3.1.3, 3.1.5, 3.1.6, 3.1.8, 3.4.5 a] arrangören kan logga in, skapa och återse ett event',
    async ({ page }) => {
        const eventName =
            `Playwright-event-${Date.now()}`;

        const startsAt = new Date(Date.now() + 30 * day);
        const deadline = new Date(startsAt.getTime() - day);
        const departureTime = new Date(startsAt.getTime() - hour);

    await loginAsOrganizer(page);

    await page.getByRole('button', {
        name: /skapa nytt event/i,
    }).click();

    await expect(page.getByRole('heading', {
            name: 'Skapa event',
            exact: true,
        })
    ).toBeVisible();

    const eventNameInput =
        page.getByLabel(
            'Eventnamn *',
            { exact: true }
        );

    const locationInput =
        page.getByLabel(
            'Plats *',
            { exact: true }
        );

    const startDateInput =
        page.getByLabel(
            'Startdatum *',
            { exact: true }
        );

    const startTimeInput =
        page.getByLabel(
            'Starttid *',
            { exact: true }
        );

    const deadlineDateInput =
        page.getByLabel(
            'Sista anmälningsdag *',
            { exact: true }
        );

    const deadlineTimeInput =
        page.getByLabel(
            'Sista anmälningstid *',
            { exact: true }
        );

    const pickupLocationInput =
        page.getByLabel(
            'Upphämtningsplats 1 *',
            { exact: true }
        );

    const departureDateInput =
        page.getByLabel(
            'Avresedatum *',
            { exact: true }
        );

    const departureTimeInput =
        page.getByLabel(
            'Avresetid *',
            { exact: true }
        );

    const descriptionInput =
        page.getByLabel(
            'Beskrivning',
                { exact: true }
        );

    await expect(
        eventNameInput
    ).toBeVisible();

    await expect(
        locationInput
    ).toBeVisible();

    await expect(
        startDateInput
    ).toBeVisible();

    await expect(
        startTimeInput
    ).toBeVisible();

    await expect(
        deadlineDateInput
    ).toBeVisible();

    await expect(
        deadlineTimeInput
    ).toBeVisible();

    await expect(
        pickupLocationInput
    ).toBeVisible();

    await expect(
        departureDateInput
    ).toBeVisible();

    await expect(
        departureTimeInput
    ).toBeVisible();

    await expect(
        descriptionInput
    ).toBeVisible();

    await eventNameInput.fill(eventName);

    await locationInput.fill('Helsingborg Arena');

    await startDateInput.fill(formatDateForInput(startsAt));

    await startTimeInput.fill(formatTimeForInput(startsAt));

    await deadlineDateInput.fill(formatDateForInput(deadline));

    await deadlineTimeInput.fill(formatTimeForInput(deadline));

    await pickupLocationInput.fill('Helsingborg C');

    await departureDateInput.fill(
        formatDateForInput(
            departureTime
        )
    );

    await departureTimeInput.fill(
        formatTimeForInput(
            departureTime
        )
    );

    await descriptionInput.fill('Ett event skapat genom playwright');

    await page.getByRole('button', {
        name: 'Skapa event', exact: true,
    }).click();

    const confirmationDialog =
        page.getByRole('dialog', {
            name: 'Klart!',
        });

    await expect(
        confirmationDialog
    ).toContainText(
        'Eventet har skapats.'
    );

    await confirmationDialog
        .getByRole('button', {
            name: 'Stäng', exact: true,
        }).click();

    await expect(
        confirmationDialog
    ).toBeHidden();

    const eventCard = page.locator('article.event-card').filter({hasText: eventName,});

    await expect(eventCard).toBeVisible();

    await expect(eventCard).toContainText('Helsingborg Arena');

    await page.reload();

    await expect(
        page.getByRole('heading', {
            name: /Mina event/i,
        })
    ).toBeVisible();

    const reloadedEventCard = page.locator('article.event-card').filter({hasText: eventName});

    await expect(reloadedEventCard).toBeVisible();

    await reloadedEventCard.getByRole('button', {
        name: /Visa event/i,
    }).click();

    await expect(
        page.getByRole('heading', {
            name: eventName,
            exact: true,
        })
    ).toBeVisible();

    const detailCard = page.locator('article.detail-card');

    await expect(detailCard).toContainText(
        'Helsingborg Arena'
        );

    await expect(detailCard).toContainText(
        'Ett event skapat genom playwright'
        );
});

test('[ID: E2E-T2, Krav: 3.1.4] arrangören kan kopiera länken till ett event',
    async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write',]);

        await loginAsOrganizer(page);

        const eventName = `Länktest-${Date.now()}`;
        const startsAt = new Date(Date.now() + 30 * day);
        const deadline = new Date(startsAt.getTime() - day);
        const departureTime = new Date(startsAt.getTime() - hour);

        const response = await page.request.post(
            '/api/events',
            {
                data: {
                    name: eventName,
                    eventLocation: 'Helsingborg',
                    description: 'Event för test av kopierad länk.',
                    startsAt: startsAt.toISOString(),
                    applicationDeadline: deadline.toISOString(),
                    travelOptions: [
                        {
                            placeName: 'Helsingborg C',
                            departureTime: departureTime.toISOString(),
                        },
                    ],
                },
            });

        expect(response.status()).toBe(201);

        await page.reload();

        const eventCard = page.locator('article.event-card').filter({ hasText: eventName });

        await expect(eventCard).toBeVisible();

        await eventCard.getByRole('button', {
            name: /Visa event/i,
        }).click();

        const linkInput = page.getByLabel('Länk till eventet');

        await expect(linkInput).toBeVisible();

        const displayedLink = await linkInput.inputValue();

        expect(displayedLink).toMatch(/\/event\/[^/]+$/);

        await page.getByRole('button', {
            name: 'Kopiera',
            exact: true,
        }).click();

        await expect(page.getByRole('status')).toContainText('Eventlänken har kopierats.');

        const copiedLink = await page.evaluate(() => navigator.clipboard.readText());

        expect(copiedLink).toBe(displayedLink);
    }
);