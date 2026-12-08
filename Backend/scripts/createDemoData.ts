import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { prisma } from '../src/prisma';
import { hashToken } from '../src/validation-and-services/tokenValidation';
import {
    encryptToken,
    decryptToken,
} from '../src/tokenEncryption';

const DAY = 24 * 60 * 60 * 1000;

async function main() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Demodata får inte skapas i produktion.');
    }

    const now = new Date();
    const origin = 'http://localhost:3000';

    // Kryptera innan något sparas för att kontrollera nyckeln.
    const demoPeople = [
        { key: 'alex', firstName: 'Alex', lastName: 'Demoförare' },
        { key: 'sam', firstName: 'Sam', lastName: 'Demopassagerare' },
        { key: 'kim', firstName: 'Kim', lastName: 'Demopassagerare' },
        { key: 'lee', firstName: 'Lee', lastName: 'Demopassagerare' },
    ].map(person => {
        const token = randomBytes(32).toString('hex');

        return {
            ...person,
            email: `coride-demo-${person.key}@example.com`,
            tokenHash: hashToken(token),
            encryptedToken: encryptToken(token),
        };
    });

    const passwordHash = await bcrypt.hash('CorideTest2026!', 12);

    const organizer = await prisma.organizer.upsert({
        where: { email: 'test@example.com' },
        update: {},
        create: {
            name: 'Testarrangör',
            email: 'test@example.com',
            password_hash: passwordHash,
        },
    });

    const participants: { token: string; revoked: boolean; id: string; email: string; first_name: string; last_name: string; }[] = [];

    for (const person of demoPeople) {
        const participant = await prisma.participant.upsert({
            where: { email: person.email },
            update: {},
            create: {
                first_name: person.firstName,
                last_name: person.lastName,
                email: person.email,
            },
        });

        const link = await prisma.personalAccessLink.upsert({
            where: { participant_id: participant.id },
            update: {},
            create: {
                participant_id: participant.id,
                token_hash: person.tokenHash,
                encrypted_token: person.encryptedToken,
            },
        });

        participants.push({
            ...participant,
            token: decryptToken(link.encrypted_token),
            revoked: link.revoked_at !== null,
        });
    }

    const scenarios = [
        {
            id: 'coride-demo-open-v1',
            name: 'Demo – öppet event',
            startsAt: new Date(now.getTime() + 14 * DAY),
            deadline: new Date(now.getTime() + 7 * DAY),
            closed: false,
        },
        {
            id: 'coride-demo-closed-v1',
            name: 'Demo – matchning efter deadline',
            startsAt: new Date(now.getTime() + 7 * DAY),
            deadline: new Date(now.getTime() - 60 * 60 * 1000),
            closed: true,
        },
    ];

    for (const scenario of scenarios) {
        const existing = await prisma.event.findUnique({
            where: { id: scenario.id },
        });

        if (existing) {
            console.log(`\nFinns redan: ${existing.name}`);
            console.log(`${origin}/event/${existing.share_token}`);
            continue;
        }

        // Event och tillhörande anmälningar sparas tillsammans.
        const event = await prisma.$transaction(async transaction => {
            const created = await transaction.event.create({
                data: {
                    id: scenario.id,
                    organizer_id: organizer.id,
                    name: scenario.name,
                    description:
                        'Påhittade uppgifter för demonstration av CorideEvent.',
                    event_location: 'Campus Helsingborg',
                    starts_at: scenario.startsAt,
                    application_deadline: scenario.deadline,
                    share_token: randomBytes(16).toString('hex'),
                    matching_status: 'NOT_STARTED',
                    travel_options: {
                        create: [
                            {
                                place_name: 'Lund C',
                                departure_time: new Date(
                                    scenario.startsAt.getTime() -
                                    60 * 60 * 1000
                                ),
                                direction: 'TO_EVENT',
                            },
                            {
                                place_name: 'Lund C',
                                departure_time: new Date(
                                    scenario.startsAt.getTime() +
                                    4 * 60 * 60 * 1000
                                ),
                                direction: 'FROM_EVENT',
                            },
                            {
                                place_name: 'Malmö C',
                                departure_time: new Date(
                                    scenario.startsAt.getTime() -
                                    90 * 60 * 1000
                                ),
                                direction: 'TO_EVENT',
                            },
                            {
                                place_name: 'Malmö C',
                                departure_time: new Date(
                                    scenario.startsAt.getTime() +
                                    4 * 60 * 60 * 1000
                                ),
                                direction: 'FROM_EVENT',
                            },
                        ],
                    },
                },
                include: { travel_options: true },
            });

            for (const [index, participant] of participants.entries()) {
                await transaction.participantEvent.create({
                    data: {
                        participant_id: participant.id,
                        event_id: created.id,
                    },
                });

                // I det öppna eventet har bara föraren en anmälan.
                // Övriga deltagare kan anmäla sig under demonstrationen.
                if (!scenario.closed && index !== 0) {
                    continue;
                }

                const options = created.travel_options.filter(
                    option => option.place_name === 'Lund C'
                );

                for (const option of options) {
                    await transaction.rideRegistration.create({
                        data: {
                            event_id: created.id,
                            participant_id: participant.id,
                            travel_option_id: option.id,
                            role: index === 0 ? 'DRIVER' : 'PASSENGER',
                            offered_seats: index === 0 ? 2 : null,
                            status: 'REGISTERED',
                        },
                    });
                }
            }

            return created;
        });

        console.log(`\nSkapat: ${event.name}`);
        console.log(`${origin}/event/${event.share_token}`);
    }

    console.log('\nPersonliga länkar:');

    for (const participant of participants) {
        console.log(
            `\n${participant.first_name} ${participant.last_name}`
        );
        console.log(`${origin}/access/${participant.token}`);

        if (participant.revoked) {
            console.log('OBS: Denna befintliga demolänk är återkallad.');
        }
    }

    console.log('\nDemodata är klar.');
    console.log('Arrangör: test@example.com');
    console.log(
        'För ett nyskapat testkonto är lösenordet CorideTest2026!.'
    );
    console.log('Ett befintligt kontos lösenord har inte ändrats.');
}

main()
    .catch(error => {
        console.error('Kunde inte skapa demodata:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

//Kör från projektrot med servern stoppad:
//npx tsx Backend/scripts/createDemoData.ts
//npm run build
//npm start