import {test, expect,} from '@playwright/test';
import{hour, day, localDateTime, loginAsOrganizer,} from "./helpers";

test('[ID: E2E-T1, Krav: 3.1.1, 3.1.2, 3.1.3, 3.1.5, 3.1.6, 3.1.8, 3.4.5 a] arrangören kan logga in, skapa och återse ett event',
    async ({ page }) => {

        const eventName = `Playwright-event-${Date.now()}`;
        const startsAt = new Date(Date.now() + 30 * day);
        const deadline = new Date(startsAt.getTime() - day);
        const departureTime = new Date(startsAt.getTime() - hour);

    await loginAsOrganizer(page);

    await page.getByRole('button', {
        name: /skapa nytt event/i,
    }).click();

    await expect(page.getByRole('heading', {
            name:'Skapa event',
            exact: true,
        })
    ).toBeVisible();

    await expect(
        page.getByLabel('Eventnamn *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Plats *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Startdatum och tid *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Sista anmälningsdag och tid *')
    ).toBeVisible();

    await expect(
        page.getByLabel('Beskrivning')
    ).toBeVisible();

    await page.getByLabel('Eventnamn *').fill(eventName);

    await page.getByLabel('Plats *').fill('Helsingborg Arena');

    await page.getByLabel('Startdatum och tid *').fill(localDateTime(startsAt));

    await page.getByLabel('Sista anmälningsdag och tid *').fill(localDateTime(deadline));

    await page.getByLabel('Startplats 1 *').fill('Helsingborg C');

    await page.getByLabel('Avresetid *').fill(localDateTime(departureTime));

    await page.getByLabel('Beskrivning').fill('Ett event skapat genom playwright');

    await page.getByRole('button', {
        name: 'Skapa event', exact: true,
    }).click();

    await expect(
        page.getByText('Eventet har sparats i databasen')
    ).toBeVisible();

    const eventCard = page.locator('article.event-card').filter({hasText: eventName});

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
            }
        );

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