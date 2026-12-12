import {test, expect,} from '@playwright/test';
import {hour, day, loginAsOrganizer, createParticipantAccess} from "./helpers";

test(    '[ID: E2E-T3, Krav: 3.2.1, 3.2.4, 3.2.5, 3.2.10, 3.2.12] deltagaren kan registrera sig och öppna sin personliga eventvy',
async ({page, context}) => {
    await loginAsOrganizer(page);

    const eventName = `Deltagartest-${Date.now()}`;

    const startsAt = new Date(Date.now() + 30 * day);

    const deadline = new Date( startsAt.getTime() - day);

    const departureTime = new Date( startsAt.getTime() - hour);

    const response = await page.request.post(
        '/api/events', {
            data: {
                name: eventName,
                eventLocation: 'Helsingborg Arena',
                description: 'Event för deltagertest',
                startsAt: startsAt.toISOString(),
                applicationDeadline: deadline.toISOString(),
                travelOptions: [{
                    placeName: 'Helsingborg C',
                    departureTime: departureTime.toISOString(),
                },],
            },
        });
    expect(response.status()).toBe(201);
    const createdEvent : { share_token: string; } = await response.json();

    expect(typeof createdEvent.share_token).toBe('string');

    await context.clearCookies();

    await page.goto(`/event/${createdEvent.share_token}`);

    await expect (
        page.getByRole('heading', {
            name: 'Anmäl till event', exact: true,
        })
    ).toBeVisible();

    const eventInformation = page.locator('article.detail-card');

    await expect (eventInformation).toContainText(eventName);

    await expect (eventInformation).toContainText('Helsingborg Arena');

    const participantEmail =`playwright-${Date.now()}@example.com`;

    await page.getByLabel('Förnamn *').fill('Raghad');

    await page.getByLabel('Efternamn *').fill('Testperson');

    await page.getByLabel('E-post *')
        .fill(participantEmail);

    await page.getByRole('button', {
        name: 'Fortsätt',
        exact: true,
    }).click();

    await expect(page.getByRole('status')
    ).toContainText('Du är nu registrerad till eventet!');

    const personalLink = page.getByRole('link', {
        name: /Till alla mina event/i,
    });

    await expect ( personalLink).toBeVisible();

    const accessPath = await personalLink.getAttribute('href');

    expect(accessPath).not.toBeNull();

    expect(accessPath?.startsWith('/access')).toBe(true);
    await personalLink.click();

    await expect(
        page.getByRole('heading', {
            name: /Hej Raghad/i,
        })
    ).toBeVisible();

    expect(page.url()).toContain('/access');

    await expect(page.getByRole('heading', {
        name: eventName,
        exact: true,
    })).toBeVisible();

});

test('[ID: E2E-T4, Krav: 3.2.2, 3.2.3, 3.2.6, 3.2.7, 3.2.11, 3.4.5 b] deltagaren kan skapa och återse en samåkningsanmälan',
    async ({ page }) => {
        const fixture = await createParticipantAccess(page);

        // Öppna sidan med deltagarens event.
        await page.goto(fixture.accessPath);

        const eventCard = page.locator('article.event-card')
            .filter({hasText: fixture.eventName,});

        await expect(eventCard).toBeVisible();

        await eventCard.getByRole('button', {
            name: /Visa event/i,
        }).click();

        await expect(page.getByRole('heading', {
                name: 'Anmäl dig till samåkning',
                exact: true,
            })
        ).toBeVisible();

        // Passagerare är standardvalet, men vi klickar
        // för att även testa att knappen fungerar.
        await page.getByRole('button', {
            name: 'Passagerare',
            exact: true,
        }).click();

        const startPlace = page.getByLabel('Startplats *');

        // Index 0 är "Välj startplats".
        // Index 1 är den första riktiga startplatsen.
        await startPlace.selectOption({
            index: 1,
        });

        await expect(startPlace).not.toHaveValue('');

        await page.getByRole('button', {
            name: 'Ja',
            exact: true,
        }).click();

        await page.getByRole('button', {
            name: 'Anmäl mig',
            exact: true,
        }).click();

        await expect(page.getByText(
                'Din samåkningsanmälan har sparats.',
                { exact: true }
            )
        ).toBeVisible();

        const registrationCard = page.locator('article.event-card.detail-card')
            .filter({ hasText: 'Din samåkningsanmälan',});

        await expect(registrationCard).toBeVisible();

        await expect(registrationCard).toContainText('Passagerare');

        await expect(registrationCard).toContainText('Helsingborg C');

        await expect(registrationCard).toContainText('Anmäld hemresa');

        await expect(registrationCard).toContainText('Registrerad');

        // Ny hämtning från servern kontrollerar att
        // anmälan verkligen har sparats.
        await page.reload();

        await expect(registrationCard).toBeVisible();

        await expect(registrationCard).toContainText('Passagerare');

        await expect(registrationCard).toContainText('Helsingborg C');

        await expect(registrationCard).toContainText('Anmäld hemresa');

        await expect(registrationCard).toContainText('Registrerad');
    }
);
test('[ID: E2E-T5, Krav: 3.2.13 a-b, 3.2.14] deltagaren kan redigera och ta bort sin anmälan före deadline',
    async ({ page }) => {
        const hourMs = 60 * 60 * 1000;
        const dayMs = 24 * hourMs;
        const startsAt = new Date(Date.now() + 30 * dayMs);
        const deadline = new Date(startsAt.getTime() - dayMs);
        const departureTime = new Date(startsAt.getTime() - hourMs);
        const eventName = `Redigeringstest-${Date.now()}`;
        const participantEmail = `redigering-${Date.now()}@example.com`;

        async function closeConfirmation(expectedMessage: string) {
            const confirmationDialog =
                page.getByRole('dialog', {
                    name: 'Klart!',
                });

            await expect(
                confirmationDialog
            ).toContainText(
                expectedMessage
            );

            await confirmationDialog
                .getByRole('button', {
                    name: 'Stäng',
                    exact: true,
                })
                .click();

            await expect(
                confirmationDialog
            ).toBeHidden();
        }

        await loginAsOrganizer(page);

        const eventResponse = await page.request.post('/api/events',
                {
                    data: {
                        name: eventName,
                        eventLocation: 'Helsingborg Arena',
                        description: 'Event för redigering och borttagning.',
                        startsAt: startsAt.toISOString(),
                        applicationDeadline: deadline.toISOString(),
                        travelOptions: [
                            {
                                placeName: 'Helsingborg C',
                                departureTime:
                                    departureTime.toISOString(),
                            },
                        ],
                    },
                }
                );

        expect(eventResponse.status()).toBe(201);

        const createdEvent: {
            id: string;
            share_token: string;
        } = await eventResponse.json();

        expect(
            typeof createdEvent.id
        ).toBe('string');

        expect(
            typeof createdEvent.share_token
        ).toBe('string');

        const accessResponse = await page.request.post(`/api/events/public/${createdEvent.share_token}/access-links`,
                {
                    data: {
                        firstName: 'Test',
                        lastName: 'Deltagare',
                        email: participantEmail,
                    },
                }
            );

        expect(accessResponse.status()).toBe(201);

        const accessData: { accessPath: string; } = await accessResponse.json();

        expect(
            accessData.accessPath
        ).toMatch(/^\/access\/[a-f0-9]{64}$/);

        await page.goto(`${accessData.accessPath}/events/${createdEvent.id}`);

        await expect(
            page.getByRole('heading', {
                name: eventName,
                exact: true,
            })
        ).toBeVisible();

        await page.getByLabel('Startplats *',
                { exact: true })
            .selectOption({index: 1,});

        await page.getByRole('button', {
            name: 'Anmäl mig',
            exact: true,
        }).click();

        await closeConfirmation('Tack för din anmälan! Din samåkningsanmälan har sparats.');

        await expect(page.getByRole('heading', {
                name: 'Din samåkningsanmälan',
                exact: true,
            })
        ).toBeVisible();

        await page.getByRole('button', {
            name: 'Redigera',
            exact: true,
        }).click();

        await expect(page.getByRole('heading', {
                name: 'Redigera anmälan',
                exact: true,
            })
        ).toBeVisible();

        await page.getByRole('button', {
            name: 'Förare',
            exact: true,
        }).click();

        await page.getByLabel('Antal passagerarplatser i bilen *',
                { exact: true }
            ).fill('4');

        await page.getByRole('button', {
            name: 'Spara ändringar',
            exact: true,
        }).click();

        await closeConfirmation('Ändringarna i din samåkningsanmälan har sparats.');

        const registrationCard =
            page.locator(
                'article.event-card.detail-card'
            ).filter({
                hasText: 'Din samåkningsanmälan',
            });

        await expect(registrationCard).toContainText('Förare');

        await expect(registrationCard).toContainText('Erbjudna platser');

        await expect(registrationCard).toContainText('4');

        page.once(
            'dialog',
            async dialog => {
                expect(
                    dialog.message()
                ).toContain(
                    'Är du säker på att du vill ta bort din anmälan?'
                );

                await dialog.accept();
            }
        );

        await registrationCard.getByRole('button', {
                name: 'Ta bort',
                exact: true,
            }).click();

        await closeConfirmation('Din samåkningsanmälan har tagits bort.');

        await expect(page.getByRole('heading', {
                name: 'Anmäl dig till samåkning',
                exact: true,
            })
        ).toBeVisible();
    }
);

test('[ID: E2E-T8, Krav: 3.2.9 a-b] efter deadline kan deltagaren inte redigera eller ta bort anmälan',
    async ({ page }) => {
        const fixture = await createParticipantAccess(page);

        await page.goto(fixture.accessPath);

        const eventCard = page.locator('article.event-card')
            .filter({hasText: fixture.eventName,});

        await eventCard.getByRole('button', {
            name: /Visa event/i,
        }).click();

        // Skapa först en riktig anmälan.
        await page.getByLabel('Startplats *')
            .selectOption({ index: 1 });

        await page.getByRole('button', {
            name: 'Anmäl mig',
            exact: true,
        }).click();

        await expect(page.getByText('Din samåkningsanmälan har sparats.',
                { exact: true })
        ).toBeVisible();

        /*
         * Hämta sidans riktiga API-svar men ersätt
         * deadline med en tidpunkt i det förflutna.
         */
        await page.route(`**/api/events/access/*/events/${fixture.eventId}`,
            async route => {
                const response = await route.fetch();
                const data = await response.json();

                data.event.application_deadline = new Date(Date.now() - day).toISOString();

                await route.fulfill({response, json: data,});
            }
        );

        await page.reload();

        const registrationCard = page.locator('article.event-card.detail-card')
            .filter({hasText: 'Din samåkningsanmälan',});

        await expect(registrationCard).toBeVisible();

        await expect(registrationCard.getByRole('button', {
                name: 'Redigera',
                exact: true,
            })
        ).toHaveCount(0);

        await expect(registrationCard.getByRole('button', {
                name: 'Ta bort',
                exact: true,
            })
        ).toHaveCount(0);
    }
);