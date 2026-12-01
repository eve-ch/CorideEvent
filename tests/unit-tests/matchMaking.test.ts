import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchMaking } from '../../Backend/src/validation-and-services/matchingAlgorithm';
import type { RideRegistration } from '@prisma/client';


test('[ID: U-T24, Krav: 3.3.8] matches passengers based on travel option and available seats', () => {
    const registrations = [
        {
            id: 'driver-1',
            event_id: 'event-1',
            role: 'DRIVER',
            travel_option_id: 'option-1',
            offered_seats: 2,
        },
        {
            id: 'driver-2',
            event_id: 'event-1',
            role: 'DRIVER',
            travel_option_id: 'option-2',
            offered_seats: 1,
        },
        {
            id: 'passenger-1',
            event_id: 'event-1',
            role: 'PASSENGER',
            travel_option_id: 'option-1',
        },
        {
            id: 'passenger-2',
            event_id: 'event-1',
            role: 'PASSENGER',
            travel_option_id: 'option-1',
        },
        {
            id: 'passenger-3',
            event_id: 'event-1',
            role: 'PASSENGER',
            travel_option_id: 'option-1',
        },
        {
            id: 'passenger-4',
            event_id: 'event-1',
            role: 'PASSENGER',
            travel_option_id: 'option-2',
        },
    ] as RideRegistration[];

    const result = matchMaking(registrations);

    assert.deepEqual(result, [
        {
            driver_registration_id: 'driver-1',
            passenger_registration_ids: ['passenger-1', 'passenger-2'],
        },
        {
            driver_registration_id: 'driver-2',
            passenger_registration_ids: ['passenger-4'],
        },
    ]);
});