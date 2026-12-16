import type { Prisma } from '@prisma/client';

export async function deleteEventRelations(
    transaction: Prisma.TransactionClient,
    eventIds: string[]
) {
    const eventFilter = {
        event_id: { in: eventIds },
    };

    await transaction.carpoolPassenger.deleteMany({
        where: {
            OR: [
                {
                    carpool: {
                        driver_registration: eventFilter,
                    },
                },
                {
                    passenger_registration: eventFilter,
                },
            ],
        },
    });

    await transaction.carpool.deleteMany({
        where: {
            driver_registration: eventFilter,
        },
    });

    await transaction.rideRegistration.deleteMany({
        where: eventFilter,
    });

    await transaction.participantEvent.deleteMany({
        where: eventFilter,
    });

    await transaction.travelOption.deleteMany({
        where: eventFilter,
    });
}