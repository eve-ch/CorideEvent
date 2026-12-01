import {Router} from 'express';
export const matchRoutes = Router();
import type { RideRegistration } from '@prisma/client';
import { prisma } from '../prisma';
import {isValidAccessToken, isAccessLinkExpired, calculateAccessLinkExpiry,} from '../validation/accessLinkValidation';
import { createHash } from 'node:crypto';


type MatchedCarpool = {
    driver_registration_id: string;
    passenger_registration_ids: string[];
};

//------------------ROUTES---------------------------------

//Hämta matchning för ett specifikt event som kan användas av arrangörer för att visa matchningsresultat på deras sida
matchRoutes.get('/:eventId/matches', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    //Kontrollera att arrangör är inloggad
    const organizerId = req.session.organizerId;
    if (!organizerId) {
        res.status(401).json({message: 'Du måste vara inloggad.',});
        return;
    }

    try {
        //Hitta eventet om de är ägare
        const event = await prisma.event.findFirst({
            where: {id: req.params.eventId, organizer_id: organizerId,},
            select: {id: true, matching_status: true,},
        });

        if (!event) { //Event saknas eller tillhör någon annan
            res.status(404).json({message: 'Eventet hittades inte.',});
            return;
        }

        // Hämta carpools och den info vi vill visa
        const carpools = await prisma.carpool.findMany({
            where: {
                driver_registration: {event_id: event.id,},
            },
            select: {
                id: true,
                driver_registration: {
                    select: {
                        participant: {
                            select: {
                                first_name: true,
                                last_name: true,
                                email: true,
                            },
                        },
                        travel_option: {
                            select: {
                                place_name: true,
                                departure_time: true,
                                direction: true,
                            },
                        },
                    },
                },
                passengers: {
                    select: {
                        passenger_registration: {
                            select: {
                                participant: {
                                    select: {
                                        first_name: true,
                                        last_name: true,
                                        email: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });

        res.json({matching_status: event.matching_status, carpools,});

    } catch (error) {
        console.error('Kunde inte hämta matchningar:', error);
        res.status(500).json({message: 'Kunde inte hämta matchningar.',});
    }

});


// Hämta resultat av matchning för en deltagare
// Ruttens path och länkvalidering kan behöva anpassas när den
// gemensamma personliga länken är implementerad!
// Rutten ska endast returnera deltagarens egna grupper för valt event.
matchRoutes.get(
    '/access/:token/events/:eventId/matches',
    async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');

        const { token, eventId } = req.params;
        if (!isValidAccessToken(token)) {
            res.status(400).json({message: 'Den personliga länken är ogiltig.',});
            return;
        }

        try {
            const tokenHash = createHash('sha256').update(token).digest('hex');
            const link = await prisma.personalAccessLink.findUnique({
                where: {token_hash: tokenHash,},
            });

            if (!link) {
                res.status(404).json({message: 'Den personliga länken hittades inte.',});
                return;
            }

            //Kan behöva ändras när gemensam länk införs?
            if (isAccessLinkExpired(link, new Date())) {
                res.status(410).json({message: 'Den personliga länken har upphört att gälla.',});
                return;
            }

            const event = await prisma.event.findUnique({
                where: {id: eventId,},
                select: {starts_at: true, matching_status: true,},
            });

            if (!event) {
                res.status(404).json({message: 'Eventet hittades inte.',});
                return;
            }

            if (calculateAccessLinkExpiry(event.starts_at) <= new Date()) {
                res.status(410).json({message: 'Åtkomsten till eventet har upphört.',});
                return;
            }

            //Hämta matchningen
            const carpools = await prisma.carpool.findMany({
                where: {
                    driver_registration: {
                        event_id: eventId,
                    },
                    OR: [
                        {
                            driver_registration: {
                                participant_id: link.participant_id,
                            },
                        },
                        {
                            passengers: {
                                some: {
                                    passenger_registration: {
                                        participant_id: link.participant_id,
                                    },
                                },
                            },
                        },
                    ],
                },
                select: {
                    id: true,
                    driver_registration: {
                        select: {
                            participant: {
                                select: {
                                    first_name: true,
                                    last_name: true,
                                    email: true,
                                },
                            },
                            travel_option: {
                                select: {
                                    place_name: true,
                                    departure_time: true,
                                    direction: true,
                                },
                            },
                        },
                    },
                    passengers: {
                        select: {
                            passenger_registration: {
                                select: {
                                    participant: {
                                        select: {
                                            first_name: true,
                                            last_name: true,
                                            email: true,
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            });

            res.json({matching_status: event.matching_status, carpools,});

        } catch (error) {
            console.error('Kunde inte hämta deltagarens matchningar:', error);
            res.status(500).json({message: 'Kunde inte hämta matchningar.',});
        }
    }
);



//-----------------HJÄLPFUNKTIONER-----------------

//Hämta anmälningar
async function getEventRegistrations(eventId: string) {
    return prisma.rideRegistration.findMany({
        where: {event_id: eventId,},
    });
}

//skapar matchningsgrupper
export function matchMaking(rideRegistrations: RideRegistration[]) {

    const drivers = rideRegistrations.filter(registration => registration.role === 'DRIVER');
    const passengers = rideRegistrations.filter(registration => registration.role === 'PASSENGER');
    const carpools: MatchedCarpool[] = [];

    //Passagerare som redan fått matchning läggs till här
    const assignedPassengers = new Set<string>();

    //Väljer passagerare till varje förare
    for (const driver of drivers) {
        const availablePassengers = passengers.filter(
            passenger =>
                passenger.event_id === driver.event_id && //samma event
                passenger.travel_option_id === driver.travel_option_id && //samma startpunkt och tid
                !assignedPassengers.has(passenger.id) //som ej har matchning redan
        );

        //Ta så många passagerare som finns plats till hos föraren
        const selectedPassengers = availablePassengers.slice(0, driver.offered_seats ?? 0);
        //Lägg till de valda passagerarna som redan matchade
        for (const passenger of selectedPassengers) {assignedPassengers.add(passenger.id);}

        //Lägg till den nya matchningsgruppen i listan med matchningsgrupper/carpools.
        carpools.push({driver_registration_id: driver.id,
            passenger_registration_ids: selectedPassengers.map(
                passenger => passenger.id
            ),
        });
    }

    return carpools;
}

//Sparar matchningsgrupper
async function saveCarpools(eventId: string, carpools: MatchedCarpool[]) {
    await prisma.$transaction(async transaction => {
        for (const carpool of carpools) {
            await transaction.carpool.create({
                data: {
                    driver_registration_id: carpool.driver_registration_id,
                    passengers: {
                        create: carpool.passenger_registration_ids.map(
                            passengerId => ({passenger_registration_id: passengerId,})
                        ),
                    },
                },
            });
        }

        await transaction.event.update({where: { id: eventId }, data: { matching_status: 'COMPLETED' },});
    });
}

//Matchningen körs här/kopplas ihop
export async function runMatchings() {
    //Hitta event vars deadline passerats och som inte tidigare matchats
    const events = await prisma.event.findMany({
        where: {application_deadline: {lte: new Date(),}, matching_status: 'NOT_STARTED',},
    });

    for (const event of events) {
        const registrations = await getEventRegistrations(event.id);
        const carpools = matchMaking(registrations);
        await saveCarpools(event.id, carpools);
    }

}