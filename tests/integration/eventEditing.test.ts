import { test } from 'node:test';
import assert from 'node:assert/strict';
import {baseUrl, prisma, login, validEventBody, createEvent, createParticipantAccess} from './helper';
import { randomUUID } from 'node:crypto';

test('[ID: API-T19, Extra funktionalitet] edits an event preserves existing travel option IDs', async () => {
    assert.ok(prisma, 'Testdatabasen ska vara initierad.');
    const database = prisma;
    const cookie = await login();
    const body = validEventBody();
    const created = await createEvent(cookie, body);
    const updatedStart = new Date(
        new Date(body.startsAt).getTime() + 2 * 60 * 60 * 1000
    );

    const optionsBefore = await database.travelOption.findMany({
        where: {
            event_id: created.id,
            direction: 'TO_EVENT',
        },
    });

    assert.ok(
        optionsBefore.length > 0,
        'Eventet ska ha minst ett resealternativ.'
    );

    const response = await fetch(`${baseUrl}/api/events/${created.id}`,
        {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookie,
            },
            body: JSON.stringify({
                ...body,
                name: 'Redigerat eventnamn',
                startsAt: updatedStart.toISOString(),
                travelOptions: optionsBefore.map(option => ({
                    id: option.id,
                    placeName: option.place_name,
                    departureTime: option.departure_time.toISOString(),
                })),
            }),
        }
    );

    assert.equal(response.status, 200);

    const savedEvent = await database.event.findUnique({
        where: {
            id: created.id,
        },
    });

    assert.ok(savedEvent);
    assert.equal(savedEvent.name, 'Redigerat eventnamn');

    const optionsAfter = await database.travelOption.findMany({
        where: {
            event_id: created.id,
            direction: 'TO_EVENT',
        },
    });

    assert.deepEqual(
        optionsAfter.map(option => option.id).sort(),
        optionsBefore.map(option => option.id).sort(),
        'Befintliga resealternativ ska behålla sina ID:n.'
    );

    const returnTrip = await database.travelOption.findFirst({
        where: {
            event_id: created.id,
            direction: 'FROM_EVENT',
        },
    });

    assert.ok(returnTrip, 'Eventet ska ha en hemresa.');

    const expectedReturnTime =
        updatedStart.getTime() + 4 * 60 * 60 * 1000;

    assert.equal(
        returnTrip.departure_time.getTime(),
        expectedReturnTime,
        'Hemresan ska uppdateras till fyra timmar efter eventets nya starttid.'
    );
});

test('[ID: API-20, Extra funktionalitet] rejects editing an event after matching is completed', async () => {
    assert.ok(prisma, 'Testdatabasen ska vara initierad.');
    const database = prisma;
    const cookie = await login();
    const body = validEventBody();
    const created = await createEvent(cookie, body);

    const optionsBefore = await database.travelOption.findMany({
        where: {
            event_id: created.id,
            direction: 'TO_EVENT',
        },
    });

    await database.event.update({
        where: {
            id: created.id,
        },
        data: {
            matching_status: 'COMPLETED',
        },
    });

    const response = await fetch(`${baseUrl}/api/events/${created.id}`,
        {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookie,
            },
            body: JSON.stringify({
                ...body,
                name: 'Detta namn ska inte sparas',
                travelOptions: optionsBefore.map(option => ({
                    id: option.id,
                    placeName: option.place_name,
                    departureTime: option.departure_time.toISOString(),
                })),
            }),
        }
    );

    assert.equal(response.status, 409);

    const savedEvent = await database.event.findUnique({
        where: {
            id: created.id,
        },
    });

    assert.ok(savedEvent);
    assert.equal(
        savedEvent.name,
        body.name,
        'Det färdigmatchade eventet ska vara oförändrat.'
    );
});

test('[ID: API-T21 Extra funktionalitet] rejects removing a travel option used by a registration', async () => {
    assert.ok(prisma, 'Testdatabasen ska vara initierad.');
    const database = prisma;

    const fixture = await createParticipantAccess();
    const cookie = await login();

    const registrationResponse = await fetch(`${baseUrl}/api/events/access/${fixture.token}/registrations`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                eventId: fixture.event.id,
                travelOptionId: fixture.travelOption.id,
                role: 'PASSENGER',
            }),
        }
    );

    assert.equal(registrationResponse.status, 201);

    const registration: { registrationId: string } = await registrationResponse.json();

    const response = await fetch(`${baseUrl}/api/events/${fixture.event.id}`,
        {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookie,
            },
            body: JSON.stringify({
                name: 'Detta namn ska inte sparas',
                eventLocation: fixture.event.event_location,
                description: fixture.event.description,
                startsAt: new Date(fixture.event.starts_at).toISOString(),
                applicationDeadline: new Date(fixture.event.application_deadline).toISOString(),

                // Den använda startplatsens ID skickas inte med.
                // Backend kommer därför att tolka detta som ett försök att ta bort den.
                travelOptions: [
                    {
                        placeName: 'Ny startplats',
                        departureTime:
                            fixture.travelOption.departure_time.toISOString(),
                    },
                ],
            }),
        }
    );

    assert.equal(response.status, 409);

    const savedOption = await database.travelOption.findUnique({
        where: {
            id: fixture.travelOption.id,
        },
    });

    assert.ok(
        savedOption,
        'Den använda startplatsen ska finnas kvar.'
    );

    const savedRegistration = await database.rideRegistration.findUnique({
            where: {
                id: registration.registrationId,
            },
        });

    assert.ok(
        savedRegistration,
        'Deltagarens anmälan ska finnas kvar.'
    );

    assert.equal(
        savedRegistration.travel_option_id,
        fixture.travelOption.id
    );

    const savedEvent = await database.event.findUnique({
        where: {
            id: fixture.event.id,
        },
    });

    assert.ok(savedEvent);
    assert.equal(
        savedEvent.name,
        fixture.event.name,
        'Eventet ska vara oförändrat när redigeringen nekas.'
    );
});

test('[ID: API- T22 Extra funktionalitet] deletes a completed event and its related data', async () => {
    assert.ok(prisma, 'Testdatabasen ska vara initierad.');
    const database = prisma;

    const cookie = await login();
    const event = await createEvent(cookie, validEventBody());

    const travelOptions = await database.travelOption.findMany({
        where: {
            event_id: event.id,
        },
    });

    const toEventOption = travelOptions.find(
        option => option.direction === 'TO_EVENT'
    );

    assert.ok(toEventOption);

    assert.ok(
        travelOptions.some(
            option => option.direction === 'FROM_EVENT'
        ),
        'Eventet ska ha ett alternativ för hemresan.'
    );

    const driver = await database.participant.create({
        data: {
            first_name: 'Anna',
            last_name: 'Testsson',
            email: `driver-${event.id}@example.com`,
        },
    });

    const passenger = await database.participant.create({
        data: {
            first_name: 'Erik',
            last_name: 'Testsson',
            email: `passenger-${event.id}@example.com`,
        },
    });

    await database.participantEvent.create({
        data: {
            participant_id: driver.id,
            event_id: event.id,
        },
    });

    await database.participantEvent.create({
        data: {
            participant_id: passenger.id,
            event_id: event.id,
        },
    });

    const accessLink = await database.personalAccessLink.create({
            data: {
                participant_id: driver.id,
                token_hash: randomUUID(),
                encrypted_token: randomUUID(),
            },
        });

    const driverRegistration = await database.rideRegistration.create({
            data: {
                event_id: event.id,
                participant_id: driver.id,
                travel_option_id: toEventOption.id,
                role: 'DRIVER',
                offered_seats: 2,
                status: 'REGISTERED',
            },
        });

    const passengerRegistration = await database.rideRegistration.create({
            data: {
                event_id: event.id,
                participant_id: passenger.id,
                travel_option_id: toEventOption.id,
                role: 'PASSENGER',
                offered_seats: null,
                status: 'REGISTERED',
            },
        });

    const carpool = await database.carpool.create({
        data: {
            driver_registration_id: driverRegistration.id,
            passengers: {
                create: {
                    passenger_registration_id:
                    passengerRegistration.id,
                },
            },
        },
    });

    await database.event.update({
        where: {
            id: event.id,
        },
        data: {
            matching_status: 'COMPLETED',
        },
    });

    const response = await fetch(`${baseUrl}/api/events/${event.id}`,
        {
            method: 'DELETE',
            headers: {
                Cookie: cookie,
            },
        }
    );

    assert.equal(response.status, 204);

    assert.equal(await database.event.findUnique({
            where: { id: event.id },
        }),
        null
    );

    assert.equal(await database.travelOption.count({
            where: { event_id: event.id },
        }),
        0
    );

    assert.equal(await database.rideRegistration.count({
            where: { event_id: event.id },
        }),
        0
    );

    assert.equal(await database.participantEvent.count({
            where: { event_id: event.id },
        }),
        0
    );

    assert.equal(await database.carpool.findUnique({
            where: { id: carpool.id },
        }),
        null
    );

    assert.equal(await database.carpoolPassenger.count({
            where: { carpool_id: carpool.id },
        }),
        0
    );

    assert.ok(await database.participant.findUnique({
            where: { id: driver.id },
        }),
        'Föraren ska behållas.'
    );

    assert.ok(await database.participant.findUnique({
            where: { id: passenger.id },
        }),
        'Passageraren ska behållas.'
    );

    assert.ok(await database.personalAccessLink.findUnique({
            where: { id: accessLink.id },
        }),
        'Den personliga länken ska behållas.'
    );
});