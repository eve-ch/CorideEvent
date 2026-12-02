import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { encryptToken } from '../../Backend/src/tokenEncryption';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import {baseUrl, email, login, prisma, getTestDatabaseUrl,} from './helper';

const matchBaseUrl = `${baseUrl}/api/events`;
const day = 24 * 60 * 60 * 1000;


// ----------------- HJÄLPFUNKTIONER -----------------

// Skapar ett event direkt i testdatabasen.
async function createMatchEvent(deadlinePassed = false) {
    assert.ok(prisma);

    const organizer = await prisma.organizer.findUnique({
        where: { email },
    });

    assert.ok(organizer);
    const now = Date.now();

    return prisma.event.create({
        data: {
            organizer_id: organizer.id,
            name: 'Matchningstest',
            description: 'Test av samåkning',
            event_location: 'Helsingborg',
            starts_at: new Date(now + 30 * day),
            application_deadline: new Date(
                now + (deadlinePassed ? -day : day)
            ),
            share_token: randomUUID(),
            matching_status: 'NOT_STARTED',
        },
    });
}


// Skapar ett resealternativ för eventet.
async function createTravelOption(eventId: string) {
    assert.ok(prisma);

    return prisma.travelOption.create({
        data: {
            event_id: eventId,
            place_name: 'Helsingborg C',
            departure_time: new Date(Date.now() + 29 * day),
            direction: 'TO_EVENT',
        },
    });
}


// Skapar deltagare och en reseanmälan.
async function createRegistration(
    eventId: string,
    travelOptionId: string,
    role: 'DRIVER' | 'PASSENGER',
    firstName: string,
    offeredSeats: number | null = null
) {
    assert.ok(prisma);

    const participant = await prisma.participant.create({
        data: {
            first_name: firstName,
            last_name: 'Testsson',
            email: `${randomUUID()}@example.com`,
        },
    });

    const registration = await prisma.rideRegistration.create({
        data: {
            event_id: eventId,
            participant_id: participant.id,
            travel_option_id: travelOptionId,
            role,
            offered_seats: offeredSeats,
            status: 'REGISTERED',
        },
    });

    return { participant, registration };
}


// Skapar en sparad matchningsgrupp.
async function createCarpool(
    driverId: string,
    passengerId: string
) {
    assert.ok(prisma);

    return prisma.carpool.create({
        data: {
            driver_registration_id: driverId,
            passengers: {
                create: {
                    passenger_registration_id: passengerId,
                },
            },
        },
    });
}


// Kör matchningen i en separat process med testdatabasen.
// Detta förhindrar att projektets vanliga databas används.
function runTestMatchings() {
    const script = `
        import { runMatchings } from './Backend/src/routes/matchRoutes.ts';

        runMatchings()
            .then(() => process.exit(0))
            .catch(error => {
                console.error(error);
                process.exit(1);
            });
    `;

    execFileSync(
        process.execPath,
        [
            path.resolve('node_modules/tsx/dist/cli.mjs'),
            '-e',
            script,
        ],
        {
            cwd: process.cwd(),
            env: {
                ...process.env,
                NODE_ENV: 'test',
                DATABASE_URL: getTestDatabaseUrl(),
            },
            timeout: 30000,
            stdio: 'pipe',
        }
    );
}

//-------------------------TEST---------------------------

test('[ID: API-T15, Krav: 3.3.4] runs matching after the deadline', async () => {
    assert.ok(prisma);

    const pastEvent = await createMatchEvent(true);
    const futureEvent = await createMatchEvent(false);

    for (const event of [pastEvent, futureEvent]) {
        const option = await createTravelOption(event.id);

        await createRegistration(event.id, option.id, 'DRIVER', 'Anna', 2);
        await createRegistration(event.id, option.id, 'PASSENGER', 'Erik');
    }

    // Kontrollera att ingen matchning finns före körningen.
    const countBefore = await prisma.carpool.count({
        where: {driver_registration: { event_id: pastEvent.id },},
    });

    assert.equal(countBefore, 0);

    // Kör matchningsfunktionen mot testdatabasen.
    runTestMatchings();

    const past = await prisma.event.findUniqueOrThrow({
        where: { id: pastEvent.id },
    });

    const future = await prisma.event.findUniqueOrThrow({
        where: { id: futureEvent.id },
    });

    assert.equal(past.matching_status, 'COMPLETED');
    assert.equal(future.matching_status, 'NOT_STARTED');

    const pastCarpools = await prisma.carpool.findMany({
        where: {driver_registration: { event_id: pastEvent.id },},
        include: { passengers: true },
    });

    const futureCarpools = await prisma.carpool.findMany({
        where: {driver_registration: { event_id: futureEvent.id },},
    });

    assert.equal(pastCarpools.length, 1);
    assert.equal(pastCarpools[0].passengers.length, 1);
    assert.equal(futureCarpools.length, 0);
});


test('[ID: API-T16, Krav: 3.1.7] organizer retrieves own matches', async () => {
    assert.ok(prisma);

    const cookie = await login();
    const event = await createMatchEvent();
    const option = await createTravelOption(event.id);

    const driver = await createRegistration(
        event.id, option.id, 'DRIVER', 'Anna', 2
    );

    const passenger = await createRegistration(
        event.id, option.id, 'PASSENGER', 'Erik'
    );

    await createCarpool(driver.registration.id, passenger.registration.id);
    await prisma.event.update({where: { id: event.id }, data: { matching_status: 'COMPLETED' },});

    // Arrangören hämtar sina matchningar.
    const response = await fetch(
        `${matchBaseUrl}/${event.id}/matches`,
        { headers: { Cookie: cookie } }
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(result.matching_status, 'COMPLETED');
    assert.equal(result.carpools.length, 1);
    assert.equal(result.carpools[0].driver_registration.participant.first_name, 'Anna');
    assert.equal(result.carpools[0].passengers[0].passenger_registration.participant.first_name, 'Erik');

    // Utan inloggning ska matchningarna inte kunna hämtas.
    const unauthorized = await fetch(`${matchBaseUrl}/${event.id}/matches`);

    assert.equal(unauthorized.status, 401);

    // Arrangören ska inte kunna se någon annans event.
    const otherOrganizer = await prisma.organizer.create({
        data: {
            name: 'Annan arrangör',
            email: `${randomUUID()}@example.com`,
            password_hash: 'test-hash',
        },
    });

    const otherEvent = await prisma.event.create({
        data: {
            organizer_id: otherOrganizer.id,
            name: 'Annat event',
            description: 'Tillhör en annan arrangör',
            event_location: 'Lund',
            starts_at: new Date(Date.now() + 30 * day),
            application_deadline: new Date(Date.now() + day),
            share_token: randomUUID(),
            matching_status: 'NOT_STARTED',
        },
    });

    const forbidden = await fetch(
        `${matchBaseUrl}/${otherEvent.id}/matches`,
        { headers: { Cookie: cookie } }
    );

    assert.equal(forbidden.status, 404);
});


test('[ID: API-T17, Krav: 3.2.8] driver retrieves matched passengers contact information', async () => {
    assert.ok(prisma);

    const event = await createMatchEvent();
    const option = await createTravelOption(event.id);

    const driver = await createRegistration(
        event.id, option.id, 'DRIVER', 'Anna', 2
    );

    const passenger = await createRegistration(
        event.id, option.id, 'PASSENGER', 'Erik'
    );

    await createCarpool(driver.registration.id, passenger.registration.id);
    await prisma.event.update({where: { id: event.id }, data: { matching_status: 'COMPLETED' },});

    // Skapa en giltig personlig länk för föraren.
    const token = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256')
        .update(token)
        .digest('hex');

    await prisma.participantEvent.create({
        data: {
            participant_id: driver.participant.id,
            event_id: event.id,
        },
    });

    await prisma.personalAccessLink.create({
        data: {
            participant_id: driver.participant.id,
            token_hash: tokenHash,
            encrypted_token: encryptToken(token),
        },
    });

    const response = await fetch(
        `${matchBaseUrl}/access/${token}/events/${event.id}/matches`
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(result.carpools.length, 1);

    const matchedPassenger =
        result.carpools[0].passengers[0]
            .passenger_registration.participant;

    assert.equal(matchedPassenger.first_name, 'Erik');
    assert.equal(matchedPassenger.last_name, 'Testsson');
    assert.equal(matchedPassenger.email, passenger.participant.email);
});


test('[ID: API-T18, Krav: 3.4.5 c] retrieves a saved match in a later request', async () => {
    assert.ok(prisma);

    const cookie = await login();
    const event = await createMatchEvent();
    const option = await createTravelOption(event.id);

    const driver = await createRegistration(
        event.id, option.id, 'DRIVER', 'Anna', 2
    );

    const passenger = await createRegistration(
        event.id, option.id, 'PASSENGER', 'Erik'
    );

    const carpool = await createCarpool(
        driver.registration.id,
        passenger.registration.id
    );

    await prisma.event.update({
        where: { id: event.id },
        data: { matching_status: 'COMPLETED' },
    });

    const url = `${matchBaseUrl}/${event.id}/matches`;

    // Första anropet.
    const firstResponse = await fetch(url, {
        headers: { Cookie: cookie },
    });

    assert.equal(firstResponse.status, 200);

    const firstResult = await firstResponse.json();

    assert.equal(firstResult.carpools.length, 1);
    assert.equal(firstResult.carpools[0].id, carpool.id);

    // Ett nytt anrop ska ge samma sparade matchning.
    const secondResponse = await fetch(url, {
        headers: { Cookie: cookie },
    });

    assert.equal(secondResponse.status, 200);

    const secondResult = await secondResponse.json();

    assert.equal(secondResult.carpools.length, 1);
    assert.equal(secondResult.carpools[0].id, carpool.id);

    // Kontrollera att matchningen fortfarande finns i databasen.
    const saved = await prisma.carpool.findUnique({
        where: { id: carpool.id },
        include: { passengers: true },
    });

    assert.ok(saved, 'Matchningen ska finnas kvar i databasen.');
    assert.equal(saved.passengers.length, 1);
});
