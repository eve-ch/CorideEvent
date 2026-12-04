import { Router } from 'express';
import { prisma } from '../prisma';
import { randomUUID } from 'node:crypto';
import { validateEvent } from '../validation-and-services/eventValidation';

export const eventRoutes = Router();

eventRoutes.get('/', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const organizerId = req.session.organizerId;

    if (!organizerId) {
        res.status(401).json({
            message: 'Du måste vara inloggad.',
        });
        return;
    }

    try {
        const events = await prisma.event.findMany({
            where: {
                organizer_id: organizerId,
            },
            include: {
                travel_options: true,
            },
            orderBy: {
                starts_at: 'asc',
            },
        });

        res.json(events);
    } catch (error) {
        console.error('Kunde inte hämta event:', error);
        res.status(500).json({
            message: 'Kunde inte hämta event.',
        });
    }
});

eventRoutes.post('/', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const organizerId = req.session.organizerId;

    if (!organizerId) {
        res.status(401).json({
            message: 'Du måste vara inloggad.',
        });
        return;
    }

    const result = validateEvent(req.body, new Date());

    if (!result.valid) {
        res.status(400).json({
            message: result.message,
        });
        return;
    }

    const {
        name,
        location,
        description,
        startsAt,
        deadline,
        travelOptions,
    } = result.data;

    try {

        const event = await prisma.event.create({
            data: {
                organizer_id: organizerId,
                name,
                description: description || null,
                event_location: location,
                starts_at: startsAt,
                application_deadline: deadline,
                share_token: randomUUID(),
                matching_status: 'NOT_STARTED',
                travel_options: {
                    create: [
                        ...travelOptions.map(option => ({
                            place_name: option.placeName,
                            departure_time: option.departureTime,
                            direction: 'TO_EVENT',
                        })),
                        {
                            place_name: location,
                            departure_time: new Date(
                                startsAt.getTime() + 4 * 60 * 60 * 1000
                            ),
                            direction: 'FROM_EVENT',
                        },
                    ],
                },
            },
        });

        res.status(201).json(event);
    } catch (error) {
        console.error('Kunde inte spara event:', error);
        res.status(500).json({
            message: 'Kunde inte spara event.',
        });
    }
});
eventRoutes.put('/:id', async(req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const organizerId = req.session.organizerId;

    if (!organizerId) {
        res.status(401).json({
            message: 'Du måste vara inloggad.',
        });
        return;
    }

    const result = validateEvent(req.body, new Date());

    if (!result.valid) {
        res.status(400).json({
            message: result.message,
        });
        return;
    }
    const {name,
        description,
        location,
        startsAt,
        deadline,
        travelOptions,
    } = result.data;

    try{
        const event = await prisma.event.findFirst({
            where: {
                id: req.params.id,
                organizer_id: organizerId,
            },
            select:{
                id:true,
                matching_status: true,
                travel_options: {
                    where: {
                        direction: 'TO_EVENT',
                    },

                    select: {
                        id: true,
                    },
                },
            },
        });

        if (!event) {
            res.status(404).json({
                message: 'Eventet hittades inte.',});
            return;
        }

        if(event.matching_status !== 'NOT_STARTED') {
            res.status(409).json({
                message: 'Eventet kan inte redigeras eftersom matchningen redan har genomförts.',
            });
            return;
        }
        const submittedIds = travelOptions.map(option => option.id)
            .filter((id): id is string => id !== undefined);
        const existingIds = new Set(event.travel_options.map(option => option.id));
        const idsToDelete = event.travel_options.map(option => option.id)
            .filter(id => !submittedIds.includes(id));

        if(submittedIds.some(id => !existingIds.has(id))){
            res.status(400).json({
                message: 'Ett resealternativ tillhör inte eventet.',
            });
            return;
        }
        if(idsToDelete.length > 0) {
            const usedOption= await prisma.rideRegistration.findFirst({
                where: {
                    travel_option_id: {
                        in: idsToDelete,
                    },
                },
                select: {
                    id: true,
                },
            });

            if(usedOption){
                res.status(409).json({
                    message: 'En startplats kan inte tas bort eftersom deltagare redan har valt den.',
                });
                return;
            }
        }
        const updatedEvent = await prisma.$transaction(async transaction => {
            await transaction.event.update({
                where: {
                    id: event.id,
                },
                data: {
                    name,
                    description: description || null,
                    event_location: location,
                    starts_at: startsAt,
                    application_deadline: deadline,

                },
            });

            for(const option of travelOptions){
                if(option.id){
                    await transaction.travelOption.update({
                        where: {
                            id: option.id,
                        },
                        data: {
                            place_name: option.placeName,
                            departure_time: option.departureTime,
                        },
                    });
                    } else{
                    await transaction.travelOption.create({
                        data: {
                            event_id: event.id,
                            place_name: option.placeName,
                            departure_time: option.departureTime,
                            direction: 'TO_EVENT',
                        },
                    });
                }
            }

            if(idsToDelete.length > 0){
                await transaction.travelOption.deleteMany({
                    where: {
                        id: {
                            in: idsToDelete,
                        },
                    },
                });
            }

            return transaction.event.findUnique({
                where: {
                    id: event.id,
                },
                include: {
                    travel_options: true,
                },
            });
        });
        res.json(updatedEvent);
    } catch(error){
        console.error(
            'Kunde inte uppdatera event:', error);

        res.status(500).json({
            message: 'Kunde inte uppdatera event.',});
    }
});


eventRoutes.delete('/:id', async(req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const organizerId = req.session.organizerId;

    if (!organizerId) {
        res.status(401).json({
            message: 'Du måste vara inloggad.',
        });
        return;
    }
    try{
        const event = await prisma.event.findFirst({
            where: {
                id: req.params.id,
                organizer_id: organizerId,
            },
            select:{
                id:true,
            },
        });
        if (!event) {
            res.status(404).json({
                message: 'Eventet hittades inte.',})
            return;
        }
        await prisma.$transaction(async transaction => {
            const registrations =
                await transaction.rideRegistration.findMany({
                    where: {
                        event_id: event.id,
                    },
                    select: {
                        id: true,
                    },
                });

            const registrationIds = registrations.map(
                registration => registration.id
            );

            const carpools = await transaction.carpool.findMany({
                where: {
                    driver_registration_id: {
                        in: registrationIds,
                    },
                },
                select: {
                    id: true,
                },
            });

            const carpoolIds = carpools.map(carpool => carpool.id);

            await transaction.carpoolPassenger.deleteMany({
                where: {
                    OR: [
                        {
                            carpool_id: {
                                in: carpoolIds,
                            },
                        },
                        {
                            passenger_registration_id: {
                                in: registrationIds,
                            },
                        },
                    ],
                },
            });

            await transaction.carpool.deleteMany({
                where: {
                    id: {
                        in: carpoolIds,
                    },
                },
            });

            await transaction.rideRegistration.deleteMany({
                where: {
                    event_id: event.id,
                },
            });

            await transaction.participantEvent.deleteMany({
                where: {
                    event_id: event.id,
                },
            });

            await transaction.travelOption.deleteMany({
                where: {
                    event_id: event.id,
                },
            });

            await transaction.event.delete({
                where: {
                    id: event.id,
                },
            });
        });

        res.status(204).send();
    } catch(error){
        console.error('Kunde inte ta bort event:', error);

        res.status(500).json({
            message: 'Kunde inte ta bort event.',
        });
    }
});
eventRoutes.get('/public/:shareToken', async (req, res) => {
    try {
        const event = await prisma.event.findUnique({
            where: {
                share_token: req.params.shareToken,
            },
            select: {
                name: true,
                description: true,
                event_location: true,
                starts_at: true,
                application_deadline: true,
            },
        });

        if (!event) {
            res.status(404).json({
                message: 'Eventet hittades inte. Kontrollera länken.',
            });
            return;
        }

        res.json(event);
    } catch (error) {
        console.error('Kunde inte hämta publikt event:', error);

        res.status(500).json({
            message: 'Kunde inte hämta eventet.',
        });
    }
});