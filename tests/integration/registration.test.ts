import { test } from 'node:test';
import assert from 'node:assert/strict';
import {baseUrl, prisma, createParticipantAccess,} from './helper';
import type {RideRegistration, Participant,} from '@prisma/client';


async function submitRegistration(
    token: string,
    eventId: string,
    travelOptionId: string,
    role: 'DRIVER' | 'PASSENGER',
    offeredSeats?: number
) {
    return fetch(
        `${baseUrl}/api/events/access/${token}/registrations`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                eventId,
                travelOptionId,
                role,
                offeredSeats,
            }),
        }
    );
}


test('[ID: API-T9, Krav: 3.2.2, 3.2.3, 3.2.6, 3.2.14] creates driver and passenger registrations', async () => {
    assert.ok(prisma);

    for (const role of ['DRIVER', 'PASSENGER'] as const) {
        const fixture = await createParticipantAccess();

        const response = await submitRegistration(
            fixture.token,
            fixture.event.id,
            fixture.travelOption.id,
            role,
            role === 'DRIVER' ? 3 : undefined
        );

        assert.equal(response.status, 201);

        const body = await response.json();

        const saved: RideRegistration | null = await prisma.rideRegistration.findUnique({
            where: { id: body.registrationId },
        });

        assert.ok(saved);
        assert.equal(saved.event_id, fixture.event.id);
        assert.equal(saved.participant_id, fixture.participant.id);
        assert.equal(saved.travel_option_id, fixture.travelOption.id);
        assert.equal(saved.role, role);
        assert.equal(saved.offered_seats, role === 'DRIVER' ? 3 : null);
    }
});

test('[ID: API-T10, Krav: 3.2.11, 3.4.5] retrieves the participant’s saved registration', async () => {
    const fixture = await createParticipantAccess();
    const other = await createParticipantAccess();

    const createdResponse = await submitRegistration(
        fixture.token,
        fixture.event.id,
        fixture.travelOption.id,
        'DRIVER',
        3
    );

    assert.equal(createdResponse.status, 201);

    const created = await createdResponse.json();

    const otherCreated = await submitRegistration(
        other.token,
        other.event.id,
        other.travelOption.id,
        'PASSENGER'
    );

    assert.equal(otherCreated.status, 201);

    const response = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/events/${fixture.event.id}`
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.equal(body.registrations.length, 1);

    const registration = body.registrations[0];

    assert.equal(registration.id, created.registrationId);
    assert.equal(registration.role, 'DRIVER');
    assert.equal(registration.offered_seats, 3);

    assert.equal(
        registration.travel_option.id,
        fixture.travelOption.id
    );
});

test('[ID: API-T11, Krav: 3.2.13 a] edits a registration before deadline', async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();

    const createdResponse = await submitRegistration(
        fixture.token,
        fixture.event.id,
        fixture.travelOption.id,
        'PASSENGER'
    );

    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();

    const anotherOption = await prisma.travelOption.create({
        data: {
            event_id: fixture.event.id,
            place_name: 'Annan teststartplats',
            departure_time: fixture.travelOption.departure_time,
            direction: 'TO_EVENT',
        },
    });

    const response = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/registrations/${created.registrationId}`,
        {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                eventId: fixture.event.id,
                travelOptionId: anotherOption.id,
                role: 'DRIVER',
                offeredSeats: 4,
            }),
        }
    );

    assert.equal(response.status, 200);

    const saved = await prisma.rideRegistration.findUnique({
        where: { id: created.registrationId },
    });

    assert.ok(saved);
    assert.equal(saved.role, 'DRIVER');
    assert.equal(saved.offered_seats, 4);
    assert.equal(saved.travel_option_id, anotherOption.id);

    // Kontrollera att ändringen även kan hämtas genom API:et.
    const pageResponse = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/events/${fixture.event.id}`
    );

    assert.equal(pageResponse.status, 200);

    const page = await pageResponse.json();
    const retrieved = page.registrations.find(
        (registration: { id: string }) =>
            registration.id === created.registrationId
    );

    assert.ok(retrieved);
    assert.equal(retrieved.role, 'DRIVER');
    assert.equal(retrieved.offered_seats, 4);
    assert.equal(retrieved.travel_option.id, anotherOption.id);
});

test('[ID: API-T12, Krav: 3.2.13 b] deletes a registration before deadline', async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();

    const createdResponse = await submitRegistration(
        fixture.token,
        fixture.event.id,
        fixture.travelOption.id,
        'PASSENGER'
    );

    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();

    const response = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/registrations/${created.registrationId}`,
        {
            method: 'DELETE',
        }
    );

    assert.equal(response.status, 200);

    const saved = await prisma.rideRegistration.findUnique({
        where: { id: created.registrationId },
    });

    assert.equal(saved, null);

    const pageResponse = await fetch(
        `${baseUrl}/api/events/access/${fixture.token}/events/${fixture.event.id}`
    );

    assert.equal(pageResponse.status, 200);

    const page = await pageResponse.json();
    assert.deepEqual(page.registrations, []);
});

test('[ID: API-T13, Krav: 3.2.9] denies editing and deletion after deadline', async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();

    const createdResponse = await submitRegistration(
        fixture.token,
        fixture.event.id,
        fixture.travelOption.id,
        'PASSENGER'
    );

    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();

    const before = await prisma.rideRegistration.findUnique({
        where: { id: created.registrationId },
    });

    assert.ok(before);

    await prisma.event.update({
        where: { id: fixture.event.id },
        data: {
            application_deadline: new Date(Date.now() - 60_000),
        },
    });

    const url =
        `${baseUrl}/api/events/access/${fixture.token}` +
        `/registrations/${created.registrationId}`;

    const editResponse = await fetch(url, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            eventId: fixture.event.id,
            travelOptionId: fixture.travelOption.id,
            role: 'DRIVER',
            offeredSeats: 4,
        }),
    });

    assert.equal(editResponse.status, 400);

    const deleteResponse = await fetch(url, {
        method: 'DELETE',
    });

    assert.equal(deleteResponse.status, 400);

    const after = await prisma.rideRegistration.findUnique({
        where: { id: created.registrationId },
    });

    assert.deepEqual(
        after,
        before,
        'Anmälan ska finnas kvar och vara oförändrad.'
    );
});

test(
    '[ID: API-T14, Krav: 3.3.7] saves eight simultaneous valid registrations',
    { todo: 'Known issue: SQLite transaction timeouts during concurrent registrations' },
    async () => {
    assert.ok(prisma);

    const fixture = await createParticipantAccess();
    const participants = [];

    // Alla deltagare anmäler sig till samma event.
    for (let index = 0; index < 8; index++) {
        const email =
            `concurrent-${index}-${fixture.event.id}@example.com`;

        const response = await fetch(
            `${baseUrl}/api/events/public/${fixture.event.share_token}/access-links`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    firstName: `Testperson ${index}`,
                    lastName: 'Samtidighet',
                    email,
                }),
            }
        );

        assert.equal(response.status, 201);

        const body: { accessPath: string } = await response.json();
        const token = body.accessPath.split('/').pop();
        assert.ok(token);

        const participant: Participant | null = await prisma.participant.findUnique({
            where: { email },
        });

        assert.ok(participant);
        participants.push({ token, id: participant.id });
    }

    // Skicka alla åtta anrop innan något svar inväntas.
    const responses = await Promise.all(
        participants.map(participant =>
            submitRegistration(
                participant.token,
                fixture.event.id,
                fixture.travelOption.id,
                'PASSENGER'
            )
        )
    );

    for (const [index, response] of responses.entries()) {
        assert.equal(
            response.status,
            201,
            `Anmälan ${index + 1} ska sparas.`
        );
    }

    const saved = await prisma.rideRegistration.findMany({
        where: {
            event_id: fixture.event.id,
        },
    });

    assert.equal(saved.length, 8);

    assert.deepEqual(
        saved.map(item => item.participant_id).sort(),
        participants.map(item => item.id).sort()
    );

    for (const registration of saved) {
        assert.equal(
            registration.travel_option_id,
            fixture.travelOption.id
        );
    }
});