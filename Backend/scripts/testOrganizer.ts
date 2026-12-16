import bcrypt from 'bcryptjs';
import { prisma } from '../src/prisma';

export const TEST_EMAIL = 'test@example.com';
export const TEST_PASSWORD = 'CorideTest2026!';

export async function upsertTestOrganizer(
    passwordMode: 'keep' | 'reset'
) {
    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12);

    return prisma.organizer.upsert({
        where: {
            email: TEST_EMAIL,
        },
        update: passwordMode === 'reset'
            ? { password_hash: passwordHash }
            : {},
        create: {
            name: 'Testarrangör',
            email: TEST_EMAIL,
            password_hash: passwordHash,
        },
    });
}