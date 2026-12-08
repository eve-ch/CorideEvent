import 'dotenv/config';
import { prisma } from '../src/prisma';

async function main() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Demoscriptet får inte köras i produktion.');
    }

    const eventIds = [
        'coride-demo-open-v1',
        'coride-demo-closed-v1',
    ];

    await prisma.$transaction(async tx => {
        await tx.carpoolPassenger.deleteMany({
            where: {
                carpool: {
                    driver_registration: {
                        event_id: { in: eventIds },
                    },
                },
            },
        });

        await tx.carpool.deleteMany({
            where: {
                driver_registration: {
                    event_id: { in: eventIds },
                },
            },
        });

        await tx.rideRegistration.deleteMany({
            where: { event_id: { in: eventIds } },
        });

        await tx.participantEvent.deleteMany({
            where: { event_id: { in: eventIds } },
        });

        await tx.travelOption.deleteMany({
            where: { event_id: { in: eventIds } },
        });

        await tx.event.deleteMany({
            where: { id: { in: eventIds } },
        });
    });

    console.log('Demoeventen och deras kopplingar har tagits bort.');
}

main()
    .catch(error => {
        console.error('Kunde inte ta bort demodata:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

// Efter att du stoppar serverna med ctrl+C kör:
//npx tsx Backend/scripts/removeDemoData.ts