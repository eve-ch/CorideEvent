import 'dotenv/config';
import { prisma } from '../src/prisma';
import { upsertTestOrganizer, TEST_EMAIL } from './testOrganizer';

async function main() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Testkontot får inte skapas i produktion.');
    }

    await upsertTestOrganizer('reset');

    console.log(`Testkonto klart: ${TEST_EMAIL}`);
}

main()
    .catch(error => {
        console.error('Kunde inte skapa testkontot:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });