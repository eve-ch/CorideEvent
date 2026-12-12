import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import DateInput, {
    dateTextToIso,
    isoToDateText,
} from './DateInput';

type EditableEvent = {
    id: string;
    name: string;
    description: string | null;
    event_location: string;
    starts_at: string;
    application_deadline: string;
    travel_options: {
        id: string;
        place_name: string;
        departure_time: string;
        direction: string;
    }[];
};

type EventFormProps = {
    event?: EditableEvent;
    onSaved: () => void;
    onCancel: () => void;
};

type TravelOptionInput = {
    id?: string;
    placeName: string;
    departureDate: string;
    departureTime: string;
};

function localDateTime(value: string) {
    const date = new Date(value);

    const localDate= new Date(date.getTime()- date.getTimezoneOffset() * 60_000);

    return localDate.toISOString().slice(0,16);
}

function EventForm({event, onSaved, onCancel,}: EventFormProps) {
    const initialStartsValue = event
        ? localDateTime(event.starts_at)
        : '';

    const initialDeadlineValue = event
        ? localDateTime(
            event.application_deadline
        )
        : '';

    const [startsDate, setStartsDate] =
        useState(
            isoToDateText(
                initialStartsValue.slice(0, 10)
            )
        );

    const [deadlineDate, setDeadlineDate] =
        useState(
            isoToDateText(
                initialDeadlineValue.slice(0, 10)
            )
        );

    const [saving, setSaving] = useState(false);

    const [error, setError] = useState('');

    const [travelOptions, setTravelOptions] =
        useState<TravelOptionInput[]>(() => {
            const existingOptions =
                event?.travel_options
                    .filter(
                        option =>
                            option.direction ===
                            'TO_EVENT'
                    )
                    .map(option => {
                        const departureValue = localDateTime(option.departure_time);

                        return {
                            id: option.id,
                            placeName:
                            option.place_name,
                            departureDate:
                                isoToDateText(
                                    departureValue.slice(0, 10)
                                ),
                            departureTime:
                                departureValue.slice(11, 16),
                        };
                    });

            return existingOptions?.length
                ? existingOptions
                : [
                    {
                        placeName: '',
                        departureDate: '',
                        departureTime: '',
                    },
                ];
        });

    const submitting = useRef(false);

    function updateTravelOption(
        index: number,
        field: keyof TravelOptionInput,
        value: string
    ) {
        setTravelOptions(current =>
            current.map(
                (option, optionIndex) =>
                    optionIndex === index
                        ? {
                            ...option,
                            [field]: value,
                        }
                        : option
            )
        );
    }

    function addTravelOption() {
        setTravelOptions(current => [
            ...current,
            {
                placeName: '',
                departureDate: '',
                departureTime: '',
            },
        ]);
    }

    function removeTravelOption(index: number) {
        setTravelOptions(current =>
            current.filter(
                (_, optionIndex) =>
                    optionIndex !== index
            )
        );
    }

    async function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (submitting.current) {
            return;
        }

        setError('');

        const form = new FormData(e.currentTarget);

        const name = String(form.get('name') ?? '').trim();

        const location = String(form.get('eventLocation') ?? '').trim();

        const startsTime = String(form.get('startsTime') ?? '');

        const deadlineTime = String(form.get('deadlineTime') ?? '');

        const startsDateIso = dateTextToIso(startsDate);

        const deadlineDateIso = dateTextToIso(deadlineDate);

        if (!name || !location) {
            setError('Ange eventnamn och plats.');
            return;
        }

        const starts = new Date(`${startsDateIso}T${startsTime}`);

        const deadline = new Date(`${deadlineDateIso}T${deadlineTime}`);

        if (
            !Number.isFinite(
                starts.getTime()
            ) ||
            !Number.isFinite(
                deadline.getTime()
            )
        ) {
            setError('Ange giltiga datum och tider.');
            return;
        }

        if (
            starts <= new Date() ||
            deadline > starts
        ) {
            setError('Eventets start måste vara i framtiden och sista anmälan måste vara senast vid eventets start.');
            return;
        }

        const preparedTravelOptions =
            travelOptions.map(option => {
                const departureDateIso =
                    dateTextToIso(
                        option.departureDate
                    );

                const departure =
                    departureDateIso
                        ? new Date(
                            `${departureDateIso}T${option.departureTime}`
                        )
                        : new Date(Number.NaN);

                return {
                    id: option.id,
                    placeName:
                        option.placeName.trim(),
                    departure,
                };
            });

        const invalidTravelOption =
            preparedTravelOptions.some(
                option =>
                    !option.placeName ||
                    !Number.isFinite(
                        option.departure.getTime()
                    )
            );

        if (invalidTravelOption) {
            setError(
                'Ange giltiga upphämtningsplatser, avresedatum och avresetider.'
            );
            return;
        }

        submitting.current = true;
        setSaving(true);

        try {
            const url = event
                ? `/api/events/${encodeURIComponent(
                    event.id
                )}`
                : '/api/events/';

            const method = event
                ? 'PUT'
                : 'POST';

            const response = await fetch(
                url,
                {
                    method,
                    headers: {
                        'Content-Type':
                            'application/json',
                    },
                    body: JSON.stringify({
                        name,
                        eventLocation:
                        location,
                        description:
                            String(
                                form.get(
                                    'description'
                                ) ?? ''
                            ).trim(),
                        startsAt:
                            starts.toISOString(),
                        applicationDeadline:
                            deadline.toISOString(),
                        travelOptions:
                            preparedTravelOptions.map(
                                option => ({
                                    id: option.id,
                                    placeName:
                                    option.placeName,
                                    departureTime:
                                        option
                                            .departure
                                            .toISOString(),
                                })
                            ),
                    }),
                }
            );

            if (!response.ok) {
                const data = await response.json();
                setError(data.message || 'Kunde inte spara event.');
                return;
            }

            onSaved();
        } catch {
            setError(
                'Kunde inte bekräfta sparandet. Kontrollera eventlistan innan du försöker igen.'
            );
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    }

    return (
        <form className="event-form" onSubmit={handleSubmit}>
            <div>
                <label htmlFor="name">Eventnamn *</label>
                <input
                    id="name"
                    name="name"
                    required
                    maxLength={200}
                    defaultValue={event?.name ?? ''}
                    placeholder="T.ex. Sigtuna Folkbildningsgala"
                />
            </div>

            <div>
                <label htmlFor="location">Plats *</label>
                <input
                    id="location"
                    name="eventLocation"
                    required
                    maxLength={300}
                    defaultValue={event?.event_location ??''}
                    placeholder="Adress eller platsnamn"
                />
            </div>

            <div className="date-time-row">
                <DateInput
                    id="startsDate"
                    name="startsDate"
                    label="Startdatum *"
                    value={startsDate}
                    onChange={setStartsDate}
                />

                <div className="date-time-field">
                    <label htmlFor="startsTime">
                        Starttid *
                    </label>

                    <input
                        id="startsTime"
                        name="startsTime"
                        type="time"
                        step="60"
                        required
                        defaultValue={
                            initialStartsValue.slice(11, 16)
                        }
                    />
                </div>
            </div>

            <div className="date-time-row">
                <DateInput
                    id="deadlineDate"
                    name="deadlineDate"
                    label="Sista anmälningsdag *"
                    value={deadlineDate}
                    onChange={setDeadlineDate}
                />

                <div className="date-time-field">
                    <label htmlFor="deadlineTime">
                        Sista anmälningstid *
                    </label>

                    <input
                        id="deadlineTime"
                        name="deadlineTime"
                        type="time"
                        step="60"
                        required
                        defaultValue={
                            initialDeadlineValue.slice(11, 16)
                        }
                    />
                </div>
            </div>

            <div>
                {travelOptions.map(
                    (option, index) => (
                        <div
                            className="travel-option-editor"
                            key={
                                option.id ??
                                index
                            }
                        >
                            <label htmlFor={`placeName-${index}`}>
                                Upphämtningsplats{' '}
                                {index + 1} *
                            </label>

                            <input
                                id={`placeName-${index}`}
                                type="text"
                                required
                                maxLength={300}
                                placeholder="T.ex. Helsingborg C"
                                value={option.placeName}
                                onChange={
                                    changeEvent =>
                                        updateTravelOption(
                                            index,
                                            'placeName',
                                            changeEvent
                                                .target
                                                .value
                                        )
                                }
                            />

                            <div className="date-time-row">
                                <DateInput
                                    id={
                                        `departureDate-${index}`
                                    }
                                    name={
                                        `departureDate-${index}`
                                    }
                                    label="Avresedatum *"
                                    value={
                                        option.departureDate
                                    }
                                    onChange={value =>
                                        updateTravelOption(
                                            index,
                                            'departureDate',
                                            value
                                        )
                                    }
                                />

                                <div className="date-time-field">
                                    <label htmlFor={`departureTime-${index}`}>
                                        Avresetid *
                                    </label>

                                    <input
                                        id={`departureTime-${index}`}
                                        type="time"
                                        step="60"
                                        required
                                        value={option.departureTime}
                                        onChange={
                                            changeEvent =>
                                                updateTravelOption(
                                                    index,
                                                    'departureTime',
                                                    changeEvent
                                                        .target
                                                        .value
                                                )
                                        }
                                    />
                                </div>
                            </div>

                            {travelOptions.length >
                                1 && (
                                    <button
                                        className="secondary-button"
                                        type="button"
                                        onClick={() =>
                                            removeTravelOption(
                                                index
                                            )
                                        }
                                        disabled={
                                            saving
                                        }
                                    >
                                        Ta bort upphämtningsplats
                                    </button>
                                )}
                        </div>
                    )
                )}

                <button
                    className="secondary-button"
                    type="button"
                    onClick={addTravelOption}
                    disabled={saving}
                >
                    + Lägg till upphämtningsplats
                </button>
            </div>

            <div>
                <label htmlFor="description">
                    Beskrivning
                </label>

                <textarea
                    id="description"
                    name="description"
                    maxLength={5000}
                    defaultValue={event?.description ?? ''}
                    placeholder="Beskriv eventet kort"
                />
            </div>

            <p className="notice">
                * Obligatoriska fält. Tider anges i din lokala tidszon.
            </p>

            {error && (
                <p
                    className="error"
                    role="alert"
                >
                    {error}
                </p>
            )}

            <button className="primary-button" type="submit" disabled={saving}>
                {saving
                    ? 'Sparar...'
                    : event
                        ? 'Spara ändringar'
                        : 'Skapa event'}
            </button>

            <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>
                Avbryt
            </button>
        </form>
    );
}

export default EventForm;