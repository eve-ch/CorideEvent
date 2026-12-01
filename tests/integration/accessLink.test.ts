import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    baseUrl,
    prisma,
    login,
    validEventBody,
    createEvent,
    createParticipantAccess,
} from './helper';

test('[ID: API-T5, Krav: 3.2.1, 3.2.5] saves participant information when creating an access link', async () => {
    assert.ok(prisma);

    const cookie = await login();
    const event = await createEvent(cookie, validEventBody());

    const participantData = {
        firstName: 'Erik',
        lastName: 'Eriksson',
        email: `erik-${event.id}@example.com`,
    };

    const response = await fetch(
        `${baseUrl}/api/events/public/${event.share_token}/access-links`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(participantData),
        }
    );

    assert.equal(response.status, 201);

    const participant = await prisma.participant.findUnique({
        where: { email: participantData.email },
    });

    assert.ok(participant);
    assert.equal(participant.first_name, participantData.firstName);
    assert.equal(participant.last_name, participantData.lastName);
    assert.equal(participant.email, participantData.email);

    const link = await prisma.personalAccessLink.findFirst({
        where: {
            event_id: event.id,
            participant_id: participant.id,
        },
    });

    assert.ok(link, 'Länken ska koppla deltagaren till rätt event.');
});

test('[ID: API-T6, Krav: 3.2.1, 3.2.5] rejects missing or blank participant information', async () => {
    assert.ok(prisma);

    const cookie = await login();
    const event = await createEvent(cookie, validEventBody());

    const validBody = {
        firstName: 'Anna',
        lastName: 'Andersson',
        email: 'required-fields@example.com',
    };

    for (const field of ['firstName', 'lastName', 'email'] as const) {
        for (const value of [undefined, '', '   ']) {
            const participantsBefore: number = await prisma.participant.count();
            const linksBefore: number = await prisma.personalAccessLink.count();

            const response = await fetch(
                `${baseUrl}/api/events/public/${event.share_token}/access-links`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        ...validBody,
                        [field]: value,
                    }),
                }
            );

            assert.equal(
                response.status,
                400,
                `${field} = ${JSON.stringify(value)} ska nekas.`
            );

            assert.equal(
                await prisma.participant.count(),
                participantsBefore
            );

            assert.equal(
                await prisma.personalAccessLink.count(),
                linksBefore
            );
        }
    }
});

test('[ID: API-T7, Krav: 3.2.12] retrieves the correct personal event data', async () => {
    const first = await createParticipantAccess();
    const second = await createParticipantAccess();

    for (const fixture of [first, second]) {
        const response = await fetch(
            `${baseUrl}/api/events/access/${fixture.token}`
        );

        assert.equal(response.status, 200);

        const body = await response.json();

        assert.equal(body.firstName, fixture.participant.first_name);
        assert.equal(body.event.name, fixture.event.name);

        const optionIds = body.event.travel_options.map(
            (option: { id: string }) => option.id
        );

        assert.ok(
            optionIds.includes(fixture.travelOption.id),
            'Rätt events resealternativ ska visas.'
        );

        const other = fixture === first ? second : first;

        assert.equal(
            optionIds.includes(other.travelOption.id),
            false,
            'Ett annat events resealternativ ska inte visas.'
        );

        assert.deepEqual(body.registrations, []);
    }
});

test('[ID: API-T8, Krav: 3.4.9] saves the expiry and denies access at and after expiry', async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();

    const link = await prisma.personalAccessLink.findFirst({
        where: {
            event_id: fixture.event.id,
            participant_id: fixture.participant.id,
        },
    });

    assert.ok(link);

    // Nuvarande tolkning: sju dygn efter eventets start.
    const expectedExpiry = new Date(
        new Date(fixture.event.starts_at).getTime() +
        7 * 24 * 60 * 60 * 1000
    );

    assert.equal(
        link.expires_at.toISOString(),
        expectedExpiry.toISOString()
    );

    const validResponse = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}`
    );

    assert.equal(validResponse.status, 200);

    // Sätt utgångstiden till nu eller en minut bakåt.
    for (const offset of [0, -60_000]) {
        await prisma.personalAccessLink.update({
            where: { id: link.id },
            data: {
                expires_at: new Date(Date.now() + offset),
            },
        });

        const response = await fetch(
            `${baseUrl}/api/events/access/${fixture.token}`
        );

        assert.equal(response.status, 410);

        const body = await response.json();

        assert.equal(
            body.message,
            'Den personliga länken gäller inte längre.'
        );
    }
});