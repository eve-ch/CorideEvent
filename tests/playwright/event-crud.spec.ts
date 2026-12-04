import {test, expect,} from '@playwright/test';

const hour= 60 *60 *1000;
const day = 24 * hour;

function localDateTime (date: Date) : string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);

    return localDate.toISOString().slice(0, 16);
}
test('[ID: E2E-T1, Krav: 3.1.1, 3.1.2, 3.1.3, 3.1.5, 3.1.6, 3.1.8, 3.4.5 a] arrangören kan logga in, skapa och återse ett event',
    async ({ page }) => {

        const eventName = `Playwright-event-${Date.now()}`;

        const startsAt = new Date(Date.now() + 30 * day);
        const deadline = new Date(startsAt.getTime() - day);
        const departureTime = new Date(startsAt.getTime() - hour);

    await page.goto('/');
    await page.getByLabel(/email/i).fill('test@example.com');

    await page.getByLabel(/lösenord/i).fill(
        'CorideTest2026!'
        );

    await page.getByRole('button', {
        name: /logga in/i,
        }).click();

    await expect(
        page.getByRole('heading', {
            name: /Mina event/i,
            })
        ).toBeVisible();

    await expect(
        page.getByRole('button', {
            name: /Skapa nytt event/i,
        })
    ).toBeVisible();

    await page.getByRole('button', {
        name: /skapa nytt event/i,
    }).click();

    await expect(
        page.getByRole('heading', {
            name:'Skapa event',
            exact: true,
        })
    ).toBeVisible();

    await expect( //hittar formulär genom dess label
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