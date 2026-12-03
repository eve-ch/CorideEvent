
//Validation for events used in eventRoutes.ts and tested in eventValidation.test.ts
type ValidatedTravelOption  = {
    id?: string;
    placeName: string;
    departureTime: Date;
};

type ValidatedEvent = {
    name: string;
    location: string;
    description: string;
    startsAt: Date;
    deadline: Date;
    travelOptions: ValidatedTravelOption [];
};

type EventValidationResult =
    | { valid: true; data: ValidatedEvent }
    | { valid: false; message: string };

export function validateEvent(
    body: unknown,
    now: Date
): EventValidationResult {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        return {
            valid: false,
            message: 'Eventets uppgifter är ogiltiga.',
        };
    }

    const input = body as Record<string, unknown>;

    if (typeof input.name !== 'string' ||
        typeof input.eventLocation !== 'string' ||
        typeof input.startsAt !== 'string' ||
        typeof input.applicationDeadline !== 'string' ||
        !Array.isArray(input.travelOptions) ||
        (
            input.description !== undefined &&
            typeof input.description !== 'string'
        )
    ) {
        return {
            valid: false,
            message: 'Eventets uppgifter är ogiltiga.',
        };
    }

    const name = input.name.trim();
    const location = input.eventLocation.trim();
    const description = (input.description ?? '').trim();
    const startsAt = new Date(input.startsAt);
    const deadline = new Date(input.applicationDeadline);

    if (!name || name.length > 200 ||
        !location || location.length > 300 ||
        !description || description.length > 5000
    ) {
        return {
            valid: false,
            message: 'Kontrollera eventnamn, plats och beskrivning.',
        };
    }

    if (!Number.isFinite(startsAt.getTime()) ||
        !Number.isFinite(deadline.getTime())
    ) {
        return {
            valid: false,
            message: 'Ange giltiga datum och tider.',
        };
    }

    if (startsAt <= now || deadline > startsAt) {
        return {
            valid: false,
            message: 'Starten måste vara i framtiden och sista anmälan senast vid starten.',
        };
    }
    const travelOptions: ValidatedTravelOption[] = [];

    for (const option of input.travelOptions) {
        if (!option || typeof option !== 'object' || Array.isArray(option)
        ) {
            return {
                valid: false,
                message: 'Kontrollera startplatser och avresetider.',
            };
        }

        const travelOption = option as Record<string, unknown>;

        if ((travelOption.id !== undefined && typeof travelOption.id !== 'string') ||
            typeof travelOption.placeName !== 'string' ||
            typeof travelOption.departureTime !== 'string'){
            return {
                valid: false,
                message: 'Kontrollera startplatser och avresetider.',
            };
        }

        const id = typeof travelOption.id ==='string' ? travelOption.id.trim() : undefined;
        const placeName = travelOption.placeName.trim();
        const departureTime = new Date(travelOption.departureTime);

        if ((id !== undefined && !id)
            ||!placeName || placeName.length > 300 ||
            !Number.isFinite(departureTime.getTime())) {
            return {
                valid: false,
                message: 'Kontrollera startplatser och avresetider.',
            };
        }

        if (departureTime <= now || departureTime > startsAt) {
            return {
                valid: false,
                message: 'Avresetiderna måste vara i framtiden och senast vid eventets start.',
            };
        }

        travelOptions.push({id,placeName, departureTime,});
    }

    if (travelOptions.length === 0) {
        return {
            valid: false,
            message: 'Lägg till minst en startplats.',
        };
    }

    return {
        valid: true,
        data: {
            name,
            location,
            description,
            startsAt,
            deadline,
            travelOptions,
        },
    };
}