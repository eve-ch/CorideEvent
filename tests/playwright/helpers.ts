import {expect, type Page,} from '@playwright/test';

export const hour = 60 * 60 * 1000;
export const day = 24 * hour;

export function localDateTime(date: Date): string {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);

    return localDate.toISOString().slice(0, 16);
}

export async function loginAsOrganizer(page: Page) {
    await page.goto('/');

    await page.getByLabel(/email/i).fill('test@example.com');

    await page.getByLabel(/lösenord/i).fill('CorideTest2026!');

    await page.getByRole('button', {
        name: /logga in/i,
    }).click();

    await expect(page.getByRole('heading', {
            name: /Mina event/i,
        })
    ).toBeVisible();
}

export async function createParticipantAccess(page: Page) {
    await loginAsOrganizer(page);

    const uniqueValue = Date.now();
    const eventName = `Samåkningstest-${uniqueValue}`;

    const startsAt = new Date(Date.now() + 30 * day);

    const deadline = new Date(startsAt.getTime() - day);

    const departureTime = new Date(startsAt.getTime() - hour);

    const eventResponse = await page.request.post('/api/events', {
            data: {
                name: eventName,
                eventLocation: 'Helsingborg Arena',
                description: 'Event för test av samåkningsanmälan.',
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

    expect(eventResponse.status()).toBe(201);

    const event: { id: string; share_token: string; } = await eventResponse.json();

    const accessResponse = await page.request.post(
        `/api/events/public/${event.share_token}/access-links`,
        {
            data: {
                firstName: 'Raghad',
                lastName: 'Testperson',
                email:
                    `playwright-${uniqueValue}@example.com`,
            },
        }
    );

    expect(accessResponse.status()).toBe(201);

    const access: { accessPath: string; } = await accessResponse.json();

    expect(access.accessPath.startsWith('/access/')
    ).toBe(true);

    // Deltagarflödet ska köras utan arrangörens session.
    await page.context().clearCookies();

    return {
        eventId: event.id,
        eventName,
        accessPath: access.accessPath,
    };
}