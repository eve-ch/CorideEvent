
import { Router } from 'express';
import { prisma } from '../../prisma';
import { isValidAccessToken, hashToken } from '../../validation-and-services/tokenValidation';
import { isEventDayPassed, isEventExpiredFromMyEvents } from '../../dateCheck';


const router = Router();

// GET-routes

// Hämtar deltagarens alla event
router.get('/access/:token/events', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = req.params.token;
    if (!isValidAccessToken(token)) {
            res.status(404).json({
                message: 'Den personliga länken är ogiltig.',
            });
            return;
        }
        try {
            const tokenHash = hashToken(token);
            const link =
                await prisma.personalAccessLink.findUnique({
                    where: {
                        token_hash: tokenHash,
                    },
                    select: {
                        participant_id: true,
                        revoked_at: true,
                        participant: {
                            select: {
                                first_name: true,
                            },
                        },
                    },
                });

            if (!link) {
                res.status(404).json({
                    message: 'Den personliga länken är ogiltig.',
                });
                return;
            }

            // Kontrollera om länken har återkallats
            if (link.revoked_at !== null) {
                res.status(410).json({
                    message:
                        'Den personliga länken gäller inte längre.',
                });
                return;
            }

            // Hämta deltagarens event via ParticipantEvent
            const participantEvents =
                await prisma.participantEvent.findMany({
                    where: {
                        participant_id: link.participant_id,
                    },
                    select: {
                        event: {
                            select: {
                                id: true,
                                name: true,
                                starts_at: true,
                                event_location: true,
                            },
                        },
                    },
                });

            // Visa endast event vars eventdag inte har passerat
            const events = participantEvents
                .map(item => item.event)
                .filter(event => !isEventDayPassed(event.starts_at));
            res.json({
                firstName: link.participant.first_name,
                events,
            });

        } catch (error) {
            console.error('Kunde inte hämta eventlista:', error);
            res.status(500).json({
                message: 'Kunde inte hämta eventlista.',
            });
        }
    });


// Hämtar detaljer för ett specifikt event
router.get('/access/:token/events/:eventId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = req.params.token;
    const eventId = req.params.eventId;

    if (!isValidAccessToken(token)){
            res.status(404).json({
                message: 'Den personliga länken är ogiltig.',
            });
            return;
        }

        try {
            // Omvandla token till hash
            const tokenHash = hashToken(token);

            // Hämta den personliga länken
            const link = await prisma.personalAccessLink.findUnique({
                where: {
                    token_hash: tokenHash,
                },
                select: {
                    participant_id: true,
                    revoked_at: true,
                    participant: {
                        select: {
                            first_name: true,
                        },
                    },
                },
            });

            if (!link) {
                res.status(404).json({
                    message: 'Den personliga länken är ogiltig.',
                });
                return;
            }

            // Kontrollera att länken inte har återkallats
            if (link.revoked_at !== null) {
                res.status(410).json({
                    message: 'Den personliga länken gäller inte längre.',
                });
                return;
            }

            // Kontrollera att deltagaren är registrerad till eventet
            const participantEvent = await prisma.participantEvent.findUnique({
                where: {
                    participant_id_event_id: {
                        participant_id: link.participant_id,
                        event_id: eventId,
                    }
                },
            });

            if (!participantEvent) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            // Hämta information om det valda eventet
            const event = await prisma.event.findUnique({
                where: {
                    id: eventId,
                },
                select: {
                    name: true,
                    description: true,
                    event_location: true,
                    starts_at: true,
                    application_deadline: true,
                    travel_options: {
                        select: {
                            id: true,
                            place_name: true,
                            departure_time: true,
                            direction: true,
                        },
                        orderBy: {
                            departure_time: 'asc',
                        },
                    },
                },
            });

            if (!event) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            // Kontrollera om eventdagen har passerat
            if (isEventDayPassed(event.starts_at)) {
                res.status(410).json({
                    message: 'Eventet har passerat och är inte längre tillgängligt.',
                });
                return;
            }

            // Hämta deltagarens alla registreringar till eventet
            const registrations = await prisma.rideRegistration.findMany({
                where: {
                    participant_id: link.participant_id,
                    event_id: eventId,
                },
                select: {
                    id: true,
                    role: true,
                    offered_seats: true,
                    status: true,
                    travel_option: {
                        select: {
                            id: true,
                            place_name: true,
                            departure_time: true,
                            direction: true,
                        },
                    },
                },
                orderBy: {
                    created_at: 'asc',
                },
            });

            // Skicka informationen till frontend
            res.json({
                firstName: link.participant.first_name,
                event,
                registrations,
            });

        } catch (error) {
            console.error(
                'Kunde inte hämta valt event:',
                error
            );

            res.status(500).json({
                message: 'Kunde inte öppna eventet.',
            });
        }
    });

export default router;