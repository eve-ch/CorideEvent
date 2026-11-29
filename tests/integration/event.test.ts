import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {baseUrl, email, password, prisma, login, validEventBody, createEvent,} from './helper';


test('[ID: API-T1, Krav: 3.1.2 ] creates an event and saves its information', async () => {
    assert.ok(prisma);

    const cookie = await login();
    const body = validEventBody();
    const created = await createEvent(cookie, body);

    const saved = await prisma.event.findUnique({
        where: { id: created.id },
        include: { organizer: true },
    });

    assert.ok(saved, 'Eventet ska finnas i databasen.');
    assert.equal(saved.name, body.name);
    assert.equal(saved.event_location, body.eventLocation);
    assert.equal(saved.description, body.description);
    assert.equal(saved.starts_at.toISOString(), body.startsAt);
    assert.equal(saved.application_deadline.toISOString(), body.applicationDeadline);
    assert.equal(saved.organizer.email, email, 'Eventet ska tillhöra den inloggade arrangören.');
});


test('[ID: API-T2, Krav: 3.1.3, 3.3.2 a, c–f] rejects missing or blank required event information', async () => {
    assert.ok(prisma);

    const cookie = await login();

    for (const field of [
        'name',
        'eventLocation',
        'description',
        'startsAt',
        'applicationDeadline',
    ] as const) {
        for (const value of [undefined, '', '   ']) {
            const body = {
                ...validEventBody(),
                [field]: value,
            };

            const countBefore: number = await prisma.event.count();

            const response = await fetch(`${baseUrl}/api/events`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookie,
                },
                body: JSON.stringify(body),
            });

            assert.equal(
                response.status,
                400,
                `${field} med värdet ${JSON.stringify(value)} ska nekas.`
            );

            assert.equal(
                await prisma.event.count(),
                countBefore,
                'Ett ogiltigt event ska inte sparas.'
            );
        }
    }
});


test('[ID: API-T3, Krav: 3.1.5] lists all own events and excludes another organizer’s events', async () => {
    assert.ok(prisma);

    const cookie = await login();

    const ownEvents = await Promise.all([
        createEvent(cookie, {
            ...validEventBody(),
            name: 'Eget event A',
        }),
        createEvent(cookie, {
            ...validEventBody(),
            name: 'Eget event B',
        }),
    ]);

    const otherOrganizer = await prisma.organizer.create({
        data: {
            name: 'Annan arrangör',
            email: 'other-organizer@example.com',
            password_hash: await bcrypt.hash(password, 4),
        },
    });

    const otherEvent = await prisma.event.create({
        data: {
            organizer_id: otherOrganizer.id,
            name: 'Annan arrangörs event',
            event_location: 'Malmö',
            description: 'Ska inte visas för testarrangören.',
            starts_at: new Date(validEventBody().startsAt),
            application_deadline: new Date(
                validEventBody().applicationDeadline
            ),
            share_token: 'other-organizer-event-token',
            matching_status: 'NOT_STARTED',
        },
    });

    const response = await fetch(`${baseUrl}/api/events`, {
        headers: { Cookie: cookie },
    });

    assert.equal(response.status, 200);

    const events: { id: string }[] = await response.json();
    const returnedIds = events.map(event => event.id);

    for (const event of ownEvents) {
        assert.ok(
            returnedIds.includes(event.id),
            'Arrangörens skapade event ska finnas i listan.'
        );
    }

    assert.equal(returnedIds.includes(otherEvent.id), false);

    const expected = await prisma.event.findMany({
        where: {
            organizer: { email },
        },
        select: { id: true },
    });

    assert.deepEqual(
        [...returnedIds].sort(),
        expected.map(event => event.id).sort(),
        'Listan ska innehålla samtliga egna event och inga andra.'
    );
});


test('[ID: API-T4, Krav: 3.4.5 a] retrieves a saved event in a later request', async () => {
    const cookie = await login();
    const body = validEventBody();

    const created = await createEvent(cookie, body);

    const response = await fetch(`${baseUrl}/api/events`, {
        headers: { Cookie: cookie },
    });

    assert.equal(response.status, 200);

    const events: {
        id: string;
        name: string;
        event_location: string;
        description: string | null;
        starts_at: string;
        application_deadline: string;
    }[] = await response.json();

    const retrieved = events.find(event => event.id === created.id);

    assert.ok(retrieved, 'Det sparade eventet ska kunna hämtas igen.');

    assert.equal(retrieved.name, body.name);
    assert.equal(retrieved.event_location, body.eventLocation);
    assert.equal(retrieved.description, body.description);

    assert.equal(
        new Date(retrieved.starts_at).toISOString(),
        body.startsAt
    );

    assert.equal(
        new Date(retrieved.application_deadline).toISOString(),
        body.applicationDeadline
    );
});