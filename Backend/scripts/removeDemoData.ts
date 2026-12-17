import 'dotenv/config';
import { prisma } from '../src/prisma';
import { deleteEventRelations } from '../src/validation-and-services/eventDeletion';

async function main() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Demoskriptet får inte köras i produktion.');
    }

    const eventIds = [
        'coride-demo-open-v1',
        'coride-demo-closed-v1',
    ];

    await prisma.$transaction(async transaction => {
        await deleteEventRelations(transaction, eventIds);

        await transaction.event.deleteMany({
            where: {
                id: { in: eventIds },
            },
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