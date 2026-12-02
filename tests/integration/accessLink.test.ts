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

    const link = await prisma.personalAccessLink.findUnique({
        where: {
            participant_id: participant.id,
        },
    });

    assert.ok(link);

    const participantEvent = await prisma.participantEvent.findUnique({
        where: {
            participant_id_event_id: {
                participant_id: participant.id,
                event_id: event.id,
            },
        },
    });

    assert.ok(participantEvent);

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


test('[ID: API-T7, Krav: 3.2.12] retrieves multiple events using one personal link', async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();

    // Skapa ett andra event.
    const cookie = await login();
    const secondEvent = await createEvent(cookie, validEventBody());

    // Koppla samma deltagare till det andra eventet.
    await prisma.participantEvent.create({
        data: {
            participant_id: fixture.participant.id,
            event_id: secondEvent.id,
        },
    });

    // Hämta eventlistan via deltagarens personliga länk.
    const response = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/events`
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.firstName, fixture.participant.first_name);

    const eventIds = body.events.map(
        (event: { id: string }) => event.id
    );

    assert.ok(
        eventIds.includes(fixture.event.id),
        'Det första eventet ska visas.'
    );

    assert.ok(
        eventIds.includes(secondEvent.id),
        'Det andra eventet ska visas.'
    );

    // Kontrollera att deltagaren bara har en personlig länk.
    const links = await prisma.personalAccessLink.findMany({
        where: {
            participant_id: fixture.participant.id,
        },
    });

    assert.equal(
        links.length,
        1,
        'Deltagaren ska bara ha en personlig länk.'
    );

    // Kontrollera att båda eventen kan öppnas med samma token.
    for (const eventId of [fixture.event.id, secondEvent.id]) {
        const eventResponse = await fetch(
            `${baseUrl}/api/events/access/${fixture.token}/events/${eventId}`
        );

        assert.equal(eventResponse.status, 200);

        const eventBody = await eventResponse.json();

        assert.ok(eventBody.event);
        assert.ok(Array.isArray(eventBody.event.travel_options));
        assert.deepEqual(eventBody.registrations, []);
    }
});



test('[ID: API-T8, Krav: 3.4.9] excludes past events from personal event list', async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();

    // Skapa ett till event för samma deltagare.
    const cookie = await login();
    const pastEvent = await createEvent(cookie, validEventBody());

    // Koppla deltagaren till det andra eventet.
    await prisma.participantEvent.create({
        data: {
            participant_id: fixture.participant.id,
            event_id: pastEvent.id,
        },
    });

    // Sätt eventets starttid till igår.
    await prisma.event.update({
        where: { id: pastEvent.id },
        data: {
            starts_at: new Date(Date.now() - 24 * 60 * 60 * 1000),
            application_deadline: new Date(Date.now() - 48 * 60 * 60 * 1000),
        },
    });

    // Hämta eventlistan
    const response = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/events`
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    // Anpassa "events" om API:et använder ett annat fältnamn.
    const eventIds = body.events.map(
        (event: { id: string }) => event.id
    );

    assert.ok(
        eventIds.includes(fixture.event.id),
        'Det kommande eventet ska visas.'
    );

    assert.equal(
        eventIds.includes(pastEvent.id),
        false,
        'Det passerade eventet ska inte visas.'
    );

    // Det passerade eventet ska fortfarande finnas i databasen.
    const savedEvent = await prisma.event.findUnique({
        where: { id: pastEvent.id },
    });

    assert.ok(
        savedEvent,
        'Det passerade eventet ska finnas kvar i databasen.'
    );
});
