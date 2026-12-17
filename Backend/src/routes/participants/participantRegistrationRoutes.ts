
import { Router } from 'express';
import { prisma } from '../../prisma';
import { isValidAccessToken, hashToken } from '../../validation-and-services/tokenValidation';
import { isEventDayPassed } from '../../dateCheck';
import { validateRegistration } from '../../validation-and-services/registrationValidation';
import type { Prisma } from '@prisma/client';

const router = Router();

async function getOrCreateReturnOption(
    transaction: Prisma.TransactionClient,
    eventId: string,
    placeName: string,
    startsAt: Date
) {
    const where = {
        event_id: eventId,
        direction: 'FROM_EVENT',
        place_name: placeName,
    };

    const existing = await transaction.travelOption.findFirst({
        where,
    });

    if (existing) {
        return existing;
    }

    return transaction.travelOption.create({
        data: {
            ...where,
            departure_time: new Date(
                startsAt.getTime() + 4 * 60 * 60 * 1000
            ),
        },
    });
}

// Starta en anmälningstransaktion i taget mot SQLite.
let registrationQueue = Promise.resolve();

function enqueueRegistration<T>(save: () => Promise<T>): Promise<T> {
    const result = registrationQueue.then(save);
    registrationQueue = result.then(() => undefined, () => undefined);
    return result;
}

// POST-, DELETE- och PUT-routes

router.post('/access/:token/registrations', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const token = req.params.token;
    const body = req.body;

    if (!isValidAccessToken(token)) {
        res.status(404).json({
            message: 'Den personliga länken är ogiltig.',
        });
        return;
    }
    const validation = validateRegistration(body);

    if (!validation.valid) {
        res.status(400).json({
            message: validation.message,
        });
        return;
    }

    const { travelOptionId, role, offeredSeats } = validation.data;

    const wantsReturnTrip = body.wantsReturnTrip === true;

    const returnOfferedSeats =
        role === 'DRIVER' && wantsReturnTrip
            ? body.returnOfferedSeats
            : null;

    try {
        const tokenHash = hashToken(token);

        const saveRegistration  = () => prisma.$transaction(async transaction => {
            const link = await transaction.personalAccessLink.findUnique({
                where: {
                    token_hash: tokenHash,
                },
                select: {
                    participant_id: true,
                    revoked_at: true,
                },
            });

            if (!link) {
                return {
                    status: 404,
                    body: { message: 'Den personliga länken är ogiltig.' },
                };
            }

            const now = new Date();

            if (link.revoked_at !== null) {
                return {
                    status: 410,
                    body: {
                        message: 'Den personliga länken gäller inte längre.',
                    },
                };
            }

            if (typeof body.eventId !== 'string' || !body.eventId.trim()) {
                return {
                    status: 400,
                    body: {
                        message: 'Eventets ID saknas.',
                    },
                };
            }
            const eventId = body.eventId.trim();

            const participantHasEvent =
                await transaction.participantEvent.findUnique({
                    where: {
                        participant_id_event_id: {
                            participant_id: link.participant_id,
                            event_id: eventId,
                        },
                    },
                });

            if (!participantHasEvent) {
                return {
                    status: 404,
                    body: { message: 'Eventet hittades inte.' },
                };
            }

            const event = await transaction.event.findUnique({
                where: { id: eventId },
                select: {
                    application_deadline: true,
                    event_location: true,
                    starts_at: true,
                },
            });

            if (!event) {
                return {
                    status: 404,
                    body: { message: 'Eventet hittades inte.' },
                };
            }

            if (now >= event.application_deadline) {
                return {
                    status: 400,
                    body: { message: 'Anmälningstiden har gått ut.' },
                };
            }

            // Kontrollera om eventdagen har passerat
            if (isEventDayPassed(event.starts_at)) {
                return {
                    status: 410,
                    body: {
                        message: 'Eventet har redan passerat.',
                    },
                };
            }

            const travelOption = await transaction.travelOption.findFirst({
                where: {
                    id: travelOptionId,
                    event_id: eventId,
                    direction: 'TO_EVENT',
                },
            });

            if (!travelOption) {
                return {
                    status: 400,
                    body: {
                        message: 'Välj ett giltigt ditresealternativ för eventet.',
                    },
                };
            }

            // Tillåt bara en ditreseanmälan per deltagare och event.
            const existing = await transaction.rideRegistration.findFirst({
                where: {
                    event_id: eventId,
                    participant_id: link.participant_id,
                    travel_option: {
                        direction: 'TO_EVENT',
                    },
                },
            });

            if (existing) {
                return {
                    status: 409,
                    body: {
                        message: 'Du har redan en ditreseanmälan till eventet.',
                    },
                };
            }

            const registration = await transaction.rideRegistration.create({
                data: {
                    event_id: eventId,
                    participant_id: link.participant_id,
                    travel_option_id: travelOption.id,
                    role,
                    offered_seats: offeredSeats,
                    status: 'REGISTERED',
                },
            });

            if (wantsReturnTrip) {
                const returnTravelOption = await getOrCreateReturnOption(
                    transaction,
                    eventId,
                    travelOption.place_name,
                    event.starts_at
                );
                await transaction.rideRegistration.create({
                    data: {
                        event_id: eventId,
                        participant_id: link.participant_id,
                        travel_option_id: returnTravelOption.id,
                        role,
                        offered_seats:
                            role === 'DRIVER' ? returnOfferedSeats : null,
                        status: 'REGISTERED',
                    },
                });
            }

            return {
                status: 201,
                body: {
                    message: 'Din reseanmälan har sparats.',
                    registrationId: registration.id,
                },
            };
        });

        const result = await enqueueRegistration(saveRegistration);
        res.status(result.status).json(result.body);
    } catch (error) {
        console.error('Kunde inte spara reseanmälan:', error);

        res.status(500).json({
            message: 'Kunde inte spara reseanmälan. Försök igen senare.',
        });
    }
});

router.delete('/access/:token/registrations/:registrationId', async (req, res) => {
        const token = req.params.token;

    if (!isValidAccessToken(token)){
            res.status(404).json({
                message: 'Den personliga länken är ogiltig.',
            });
            return;
        }
        try {
            const tokenHash = hashToken(token);

            const now = new Date();

            const link = await prisma.personalAccessLink.findUnique({
                where: {
                    token_hash: tokenHash,
                },
                select: {
                    participant_id: true,
                    revoked_at: true,
                },
            });

            if (!link) {
                res.status(404).json({
                    message: 'Den personliga länken är ogiltig.',
                });
                return;
            }

            if (link.revoked_at !== null) {
                res.status(410).json({
                    message: 'Den personliga länken gäller inte längre.',
                });
                return;
            }

            const registration =
                await prisma.rideRegistration.findFirst({
                    where: {
                        id: req.params.registrationId,
                        participant_id: link.participant_id,
                    },
                });

            if (!registration) {
                res.status(404).json({
                    message: 'Anmälan hittades inte.',
                });
                return;
            }

            const event = await prisma.event.findUnique({
                where: {
                    id: registration.event_id,
                },
                select: {
                    application_deadline: true,
                    starts_at: true,
                },
            });

            if (!event) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            if (now >= event.application_deadline) {
                res.status(400).json({
                    message: 'Anmälningstiden har gått ut.',
                });
                return;
            }

            if (isEventDayPassed(event.starts_at)) {
                res.status(410).json({
                    message: 'Eventet har redan passerat.',
                });
                return;
            }

            await prisma.rideRegistration.deleteMany({
                where: {
                    participant_id: registration.participant_id,
                    event_id: registration.event_id,
                },
            });

            res.json({
                message: 'Anmälan har tagits bort.',
            });
        } catch (error) {
            console.error(
                'Kunde inte ta bort anmälan:',
                error
            );

            res.status(500).json({
                message: 'Kunde inte ta bort anmälan.',
            });
        }
    });

router.put('/access/:token/registrations/:registrationId', async (req, res) => {
        const token = req.params.token;
        const registrationId = req.params.registrationId;
        const body = req.body;

    if (!isValidAccessToken(token)) {
            res.status(404).json({
                message: 'Den personliga länken är ogiltig.',
            });
            return;
        }
    const validation = validateRegistration(body);

    if (!validation.valid) {
        res.status(400).json({
            message: validation.message,
        });
        return;
    }

    if (typeof body.eventId !== 'string' || !body.eventId.trim()) {
        res.status(400).json({
            message: 'Eventets ID saknas.',
        });
        return;
    }

    const eventId = body.eventId.trim();
    const { travelOptionId, role, offeredSeats } = validation.data;

    const wantsReturnTrip = body.wantsReturnTrip === true;

    const returnOfferedSeats =
        role === 'DRIVER' && wantsReturnTrip
            ? body.returnOfferedSeats
            : null;


        try {
            const now = new Date();
            const tokenHash = hashToken(token);

            const link =
                await prisma.personalAccessLink.findUnique({
                    where: {
                        token_hash: tokenHash,
                    },
                    select: {
                        participant_id: true,
                        revoked_at: true,
                    },
                });

            if (!link) {
                res.status(404).json({
                    message: 'Den personliga länken är ogiltig.',
                });
                return;
            }

            if (link.revoked_at !== null) {
                res.status(410).json({
                    message:
                        'Den personliga länken gäller inte längre.',
                });
                return;
            }

            const participantHasEvent =
                await prisma.participantEvent.findUnique({
                    where: {
                        participant_id_event_id: {
                            participant_id: link.participant_id,
                            event_id: eventId,
                        }
                    },
                });

            if (!participantHasEvent) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            const event = await prisma.event.findUnique({
                where: { id: eventId },
                select: {
                    application_deadline: true,
                    event_location: true,
                    starts_at: true,
                },
            });

            if (!event) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            if (now >= event.application_deadline) {
                res.status(400).json({
                    message: 'Anmälningstiden har gått ut.',
                });
                return;
            }

            if (isEventDayPassed(event.starts_at)) {
                res.status(410).json({
                    message: 'Eventet har redan passerat.',
                });
                return;
            }

            const travelOption =
                await prisma.travelOption.findFirst({
                    where: {
                        id: travelOptionId,
                        event_id: eventId,
                        direction: 'TO_EVENT',
                    },
                });

            if (!travelOption) {
                res.status(400).json({
                    message:
                        'Välj ett giltigt ditresealternativ för eventet.',
                });
                return;
            }

            const registration =
                await prisma.rideRegistration.findFirst({
                    where: {
                        id: registrationId,
                        participant_id: link.participant_id,
                        event_id: eventId,
                    },
                });

            if (!registration) {
                res.status(404).json({
                    message: 'Anmälan hittades inte.',
                });
                return;
            }

            await prisma.$transaction(async (transaction) => {

                // Uppdatera utresan
                await transaction.rideRegistration.update({
                    where: {
                        id: registrationId,
                    },
                    data: {
                        role,
                        offered_seats: offeredSeats,
                        travel_option_id: travelOptionId,
                    },
                });

                // Hitta deltagarens eventuella hemresa
                const returnRegistration =
                    await transaction.rideRegistration.findFirst({
                        where: {
                            participant_id: link.participant_id,
                            event_id: eventId,
                            travel_option: {
                                direction: 'FROM_EVENT',
                            },
                        },
                    });

                if (wantsReturnTrip) {

                    // Hitta eventets automatiska hemresealternativ
                    const returnTravelOption = await getOrCreateReturnOption(
                        transaction,
                        eventId,
                        travelOption.place_name,
                        event.starts_at
                    );

                    const returnData = {
                        role,
                        offered_seats:
                            role === 'DRIVER'
                                ? Number(returnOfferedSeats)
                                : null,
                        travel_option_id: returnTravelOption.id,
                    };

                    if (returnRegistration) {

                        // Uppdatera befintlig hemresa
                        await transaction.rideRegistration.update({
                            where: {
                                id: returnRegistration.id,
                            },
                            data: returnData,
                        });

                    } else {

                        // Skapa hemresa
                        await transaction.rideRegistration.create({
                            data: {
                                event_id: eventId,
                                participant_id: link.participant_id,
                                ...returnData,
                                status: 'REGISTERED',
                            },
                        });
                    }

                } else if (returnRegistration) {

                    // Deltagaren valde Nej – ta bort hemresan
                    await transaction.rideRegistration.delete({
                        where: {
                            id: returnRegistration.id,
                        },
                    });
                }
            });
            res.json({
                message: 'Anmälan har uppdaterats.',
            });

        } catch (error) {
            console.error(
                'Kunde inte uppdatera anmälan:',
                error
            );

            res.status(500).json({
                message:
                    'Kunde inte uppdatera anmälan.',
            });
        }
    });

export default router;