import {expect, test, type Page,} from '@playwright/test';
import {hour, day, localDateTime, loginAsOrganizer, createParticipantAccess} from "./helpers";

test('[ID: E2E-T6, Krav: 3.2.8] föraren kan se information om matchade passagerare',
    async ({ page }) => {
        const fixture = await createParticipantAccess(page);

        // Ersätt matchningssvaret med ett färdigt resultat för att testa gränssnittet.
        await page.route('**/api/events/access/**/matches',
            async route => { await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        matching_status: 'COMPLETED',
                        application_deadline: new Date(Date.now() - day).toISOString(),
                        carpools: [
                            {
                                id: 'test-carpool',
                                driver_registration: {
                                    participant: {
                                        first_name: 'Raghad',
                                        last_name: 'Förare',
                                        email: 'driver@example.com',},
                                    travel_option: {
                                        place_name: 'Helsingborg C',
                                        departure_time: new Date(Date.now() + day).toISOString(),
                                        direction: 'TO_EVENT',},
                                },
                                passengers: [
                                    {
                                        passenger_registration: {
                                            participant: {
                                                first_name: 'Evelina',
                                                last_name: 'Passagerare',
                                                email: 'evelina@example.com',},},
                                    },],
                            },],
                    }),
                });
            });

        await page.goto(fixture.accessPath);

        const eventCard = page.locator('article.event-card')
            .filter({hasText: fixture.eventName,});

        await eventCard.getByRole('button', {
            name: /Visa event/i,
        }).click();

        const matchSection = page.locator('section.match-page');

        await expect(matchSection).toBeVisible();

        await expect(matchSection).toContainText('Din samåkningsmatchning');

        await expect(matchSection).toContainText('Bekräftad');

        await expect(matchSection).toContainText('Förare');

        await expect(matchSection).toContainText('Raghad Förare');

        await expect(matchSection).toContainText('Passagerare');

        await expect(matchSection).toContainText('Evelina Passagerare');

        await expect(matchSection).toContainText('evelina@example.com');
    }
);

test('[ID: E2E-T7, Krav: 3.1.7] arrangören kan se matchningar mellan förare och passagerare',
    async ({ page }) => {
        const fixture = await createParticipantAccess(page);

        // Ersätt arrangörens matchningssvar med en färdig samåkningsgrupp.
        await page.route(`**/api/events/${fixture.eventId}/matches`,
            async route => {
                await route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                        matching_status: 'COMPLETED',
                        carpools: [
                            {
                                id: 'organizer-test-carpool',
                                driver_registration: {
                                    participant: {
                                        first_name: 'Raghad',
                                        last_name: 'Förare',
                                        email: 'driver@example.com',},
                                    travel_option: {
                                        place_name: 'Helsingborg C',
                                        departure_time: new Date(Date.now() + day).toISOString(),
                                        direction: 'TO_EVENT',},
                                },
                                passengers: [
                                    {
                                        passenger_registration: {
                                            participant: {
                                                first_name: 'Evelina',
                                                last_name: 'Passagerare',
                                                email: 'evelina@example.com',},
                                        },
                                    },],
                            },],
                    }),
                });
            });

        // createParticipantAccess tar bort arrangörens
        // cookie, därför loggar vi in igen.
        await loginAsOrganizer(page);

        const eventCard = page.locator('article.event-card')
            .filter({hasText: fixture.eventName,});

        await expect(eventCard).toBeVisible();

        await eventCard.getByRole('button', {
            name: /Visa event/i,
        }).click();

        const matchCard = page.locator('section.match-status-card');

        await expect(matchCard).toBeVisible();

        await expect(matchCard).toContainText('Samåkningsmatchningar');

        await expect(matchCard).toContainText('Totalt 1 samåkningar för eventet');

        await expect(matchCard).toContainText('Till eventet');

        await expect(matchCard).toContainText('1 matchningar');

        await expect(matchCard).toContainText('Raghad Förare');

        await expect(matchCard).toContainText('driver@example.com');

        await expect(matchCard).toContainText('Evelina Passagerare');

        await expect(matchCard).toContainText('evelina@example.com');

        await expect(matchCard).toContainText('Helsingborg C');

        await expect(matchCard).toContainText('Hem från eventet');

        await expect(matchCard).toContainText('0 matchningar');
    });