import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

//Tester använder eget konto och server
const baseUrl = 'http://127.0.0.1:3001';
const email = 'integration-test@example.com';
const password = 'TestPassword123!';


let testDatabaseUrl = '';
let directory: string | undefined; //sökväg till en tillfällig mapp
let prisma: PrismaClient | undefined; //prisma klienten för testdatabasen
let server: ChildProcess | undefined; //en backendprocess
let serverOutput = ''; //för felmeddelanden och loggar

//förberedelse före varje testfil
before(async () => {
    // Avbryt om en annan server redan använder adressen.
    let occupied = false;

    try {
        await fetch(baseUrl, {
            signal: AbortSignal.timeout(1000),
        });
        occupied = true;
    } catch {
        // Ingen HTTP-server svarade.
    }

    if (occupied) {
        throw new Error(
            'Port 3001 används redan. Stäng processen som använder testporten.'
        );
    }

    // Skapa en unik, tillfällig databas och sökväg.
    directory = await mkdtemp( //hämta OS mapp för tillfällig filer
        path.join(tmpdir(), 'coride-integration-')
    );

    const databaseFile = path
        .join(directory, 'test.db')
        .replace(/\\/g, '/');

    const databaseUrl = `file:${databaseFile}`;
    testDatabaseUrl = databaseUrl;

    const testEnvironment = {
        ...process.env,
        NODE_ENV: 'test',
        PORT: '3001',
        DATABASE_URL: databaseUrl,
        SESSION_SECRET: 'integration-tests-only-session-secret',
        LOCAL_ACCESS_LINKS: 'true',
    };

    // Använd projektets installerade Prisma, skapar tabeller i test-databasen.
    execFileSync(
        process.execPath,
        [
            path.resolve('node_modules/prisma/build/index.js'),
            'migrate',
            'deploy',
        ],
        {
            cwd: process.cwd(),
            env: testEnvironment,
            stdio: 'pipe',
        }
    );

    //Databasanslutning
    prisma = new PrismaClient({
        datasources: {
            db: {
                url: databaseUrl,
            },
        },
    });

    // Testkontot finns endast i testdatabasen. Skapa testkonto.
    await prisma.organizer.create({
        data: {
            name: 'Integrationstest',
            email,
            password_hash: await bcrypt.hash(password, 4),
        },
    });

    // Starta servern.
    server = spawn(
        process.execPath,
        [
            path.resolve('node_modules/tsx/dist/cli.mjs'),
            'Backend/src/server.ts',
        ],
        {
            cwd: process.cwd(),
            env: testEnvironment,
            stdio: ['ignore', 'pipe', 'pipe'],
        }
    );

    //loggar
    server.stdout?.on('data', chunk => {
        serverOutput += chunk.toString();
    });

    server.stderr?.on('data', chunk => {
        const message = chunk.toString();
        serverOutput += message;
        process.stderr.write(message);
    });

    let startupError: Error | undefined;

    server.on('error', error => {
        startupError = error;
    });

    // Vänta tills backend svarar.
    for (let attempt = 0; attempt < 100; attempt++) {
        if (startupError) {
            throw startupError;
        }

        if (server.exitCode !== null) {
            throw new Error(
                `Testservern avslutades:\n${serverOutput}`
            );
        }

        try {
            const response = await fetch(
                `${baseUrl}/api/auth/login`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({}),
                    signal: AbortSignal.timeout(1000),
                }
            );

            await response.text();

            if (response.status === 400) {
                return;
            }
        } catch {
            // Servern är ännu inte redo.
        }

        await delay(100);
    }

    throw new Error(
        `Testservern blev inte redo:\n${serverOutput}`
    );
}, { timeout: 60_000 });

after(async () => {
    try {
        if (
            server &&
            server.exitCode === null &&
            server.signalCode === null
        ) {
            const exited = once(server, 'exit');
            server.kill();
            await exited;
        }
    } finally {
        await prisma?.$disconnect();

        if (directory) {
            await rm(directory, {
                recursive: true,
                force: true,
                maxRetries: 5,
                retryDelay: 200,
            });
        }
    }
});

//--------------HJÄLPFUNKTIONER----------------------------


//Logga in och returnera cookie
async function login(): Promise<string> {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
    });

    assert.equal(response.status, 200);

    const setCookie = response.headers.get('set-cookie');
    assert.ok(setCookie, 'Inloggningen ska ge en sessionscookie.');

    return setCookie.split(';')[0];
}


//Returnera ett event-objekt med giltiga uppgifter
function validEventBody() {
    const startsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const deadline = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
    const departureTime = new Date(startsAt.getTime() - 60 *60 * 1000);

    return {
        name: 'Integrationstest',
        eventLocation: 'Helsingborg',
        description: 'Ett event för integrationstester.',
        startsAt: startsAt.toISOString(),
        applicationDeadline: deadline.toISOString(),
        travelOptions: [{
            placeName: 'Teststartplats',
            departureTime: departureTime.toISOString(),
        },],
    };
}


async function createEvent(
    cookie: string,
    body: ReturnType<typeof validEventBody>
) {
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
        201, //201 created
        'Ett giltigt event ska kunna skapas.'
    );

    const event = await response.json();
    assert.equal(typeof event.id, 'string');

    return event;
}

export async function createParticipantAccess(
    deadlinePassed = false //om inget argument anges sätts deadline till dåtid
) {
    assert.ok(prisma);

    //logga in testarrangör, skapa event och spara cookiesessionen
    const cookie = await login();
    const body = validEventBody();
    const event = await createEvent(cookie, body);

    // Skapa testets resealternativ direkt i testdatabasen.
    // Hämta resealternativet som skapades tillsammans med eventet.
    const travelOption = await prisma.travelOption.findFirst({
        where: {
            event_id: event.id,
            direction: 'TO_EVENT',
        },
    });

    assert.ok(travelOption);

    //skapa deltagare och personlig länk
    const participantEmail =
        `participant-${event.id}@example.com`;

    const response = await fetch(
        `${baseUrl}/api/events/public/${event.share_token}/access-links`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                firstName: 'Anna',
                lastName: 'Andersson',
                email: participantEmail,
            }),
        }
    );

    assert.equal(response.status, 201);

    const access: { accessPath: string } = await response.json();

    const token = access.accessPath.split('/').pop();
    assert.ok(token);

    const participant = await prisma.participant.findUnique({
        where: { email: participantEmail },
    });

    assert.ok(participant);

    if (deadlinePassed) { //om vi vill kontrollera beteende efter deadline
        await prisma.event.update({
            where: { id: event.id },
            data: {
                application_deadline: new Date(
                    Date.now() - 60 * 1000
                ),
            },
        });
    }

    return {
        event,
        travelOption,
        token,
        participant,
    };
}

export function getTestDatabaseUrl(): string {
    assert.ok(testDatabaseUrl, 'Testdatabasen måste vara initierad.');
    return testDatabaseUrl;
}

export {
    baseUrl,
    email,
    password,
    prisma,
    login,
    validEventBody,
    createEvent,
};