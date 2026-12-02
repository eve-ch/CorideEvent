import type { RideRegistration } from '@prisma/client';

export type MatchedCarpool = {
    driver_registration_id: string;
    passenger_registration_ids: string[];
};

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