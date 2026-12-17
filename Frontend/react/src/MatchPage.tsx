
import { useEffect, useState } from "react";

type MatchParticipant = {
    first_name: string;
    last_name: string;
    email: string;
};

type MatchedCarpool = {
    id: string;
    driver_registration: {
        participant: MatchParticipant;
        travel_option: {
            place_name: string;
            departure_time: string;
            direction: string;
        };
    };
    passengers: {
        passenger_registration: {
            participant: MatchParticipant;
        };
    }[];
};

type MatchResponse = {
    matching_status: "NOT_STARTED" | "COMPLETED";
    application_deadline: string;
    carpools: MatchedCarpool[];
};

type MatchPageProps = {
    token: string;
    eventId: string;
    compact?: boolean;
};

type DisplayStatus = "OPEN" | "CONFIRMED" | "NOT_FOUND";

function getDisplayStatus(match: MatchResponse): DisplayStatus {
    if (match.matching_status !== "COMPLETED") {
        return "OPEN";
    }

    const hasMatch = match.carpools.some(
        (carpool) => carpool.passengers.length > 0
    );

    return hasMatch ? "CONFIRMED" : "NOT_FOUND";
}


function getDirectionStatus(
    match: MatchResponse,
    direction: "TO_EVENT" | "FROM_EVENT"
): DisplayStatus {
    // Anmälan är fortfarande öppen
    if (new Date() < new Date(match.application_deadline)) {
        return "OPEN";
    }

    if (match.matching_status !== "COMPLETED") {
        return "OPEN";
    }

    // Kontrollera om deltagaren har en matchning för riktningen
    const directionCarpools = match.carpools.filter(
        carpool =>
            carpool.driver_registration.travel_option.direction === direction
    );

    const hasMatch = directionCarpools.some(
        carpool => carpool.passengers.length > 0
    );

    return hasMatch ? "CONFIRMED" : "NOT_FOUND";
}




function getStatusText(status: DisplayStatus) {
    switch (status) {
        case "OPEN":
            return "Anmälan öppen";
        case "CONFIRMED":
            return "Bekräftad";
        case "NOT_FOUND":
            return "Ingen matchning hittades";
    }
}

export default function MatchPage({
                                      token,
                                      eventId,
                                      compact = false,
                                  }: MatchPageProps) {
    const [match, setMatch] = useState<MatchResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        async function fetchMatch() {
            try {
                setLoading(true);
                setError(null);

                const response = await fetch(
                    `/api/events/access/${token}/events/${eventId}/matches`,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                if (!response.ok) {
                    throw new Error("Kunde inte hämta matchningsinformationen.");
                }

                const data: MatchResponse = await response.json();
                setMatch(data);
            } catch (err) {
                if (err instanceof Error && err.name === "AbortError") {
                    return;
                }

                setError("Det gick inte att hämta matchningen.");
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchMatch();

        return () => controller.abort();
    }, [token, eventId]);

    if (loading) {
        return <p>Hämtar matchningsinformation...</p>;
    }

    if (error || !match) {
        return <p>{error ?? "Ingen matchningsinformation tillgänglig."}</p>;
    }

    const status = getDisplayStatus(match);

    // Kompakt läge: används i MyEventsPage
    if (compact) {
        return (
            <span className={`match-status ${status.toLowerCase().replace("_", "-")}`}>
                {getStatusText(status)}
            </span>
        );
    }

    // Detaljerat läge: används i PersonalEventPage

    const toEventCarpools = match.carpools.filter(
        carpool =>
            carpool.driver_registration.travel_option.direction === "TO_EVENT"
    );

    const fromEventCarpools = match.carpools.filter(
        carpool =>
            carpool.driver_registration.travel_option.direction === "FROM_EVENT"
    );

    const toEventStatus = getDirectionStatus(match, "TO_EVENT");
    const fromEventStatus = getDirectionStatus(match, "FROM_EVENT");

    function renderCarpoolSection(
        title: string,
        carpools: MatchedCarpool[],
        status: DisplayStatus,
        direction: "TO_EVENT" | "FROM_EVENT"
    ) {
        return (
            <div className="match-direction-section">
                <div className="match-direction-header">
                    <h3>{title}</h3>

                    <span className={`match-status ${status.toLowerCase().replace("_", "-")}`}>
                    {getStatusText(status)}
                </span>
                </div>

                {status === "OPEN" && (
                    <p>Vi arbetar med att hitta en matchning åt dig.</p>
                )}

                {status === "NOT_FOUND" && (
                    <p>
                        Tyvärr hittades ingen matchning för {
                        direction === "TO_EVENT" ? "ditresan" : "hemresan"
                    }.
                    </p>
                )}

                {status === "CONFIRMED" && carpools.map(myCarpool => {
                    const passengers = myCarpool.passengers.map(
                        passenger =>
                            passenger.passenger_registration.participant
                    );

                    return (
                        <div className="matched-carpool" key={myCarpool.id}>
                            <p>
                                <strong className="travel-label">
                                    {direction === 'FROM_EVENT' ? 'Destination:' : 'Avreseplats:'}
                                </strong>{" "}
                                {myCarpool.driver_registration.travel_option.place_name}
                            </p>

                            <p>
                                <strong className="travel-label">
                                    Avresetid:
                                </strong>{" "}
                                {new Date(
                                    myCarpool.driver_registration.travel_option.departure_time
                                ).toLocaleString("sv-SE")}
                            </p>

                            <h4 className="travel-label">Förare</h4>

                            <p>
                                {myCarpool.driver_registration.participant.first_name}{" "}
                                {myCarpool.driver_registration.participant.last_name},{" "}
                                {myCarpool.driver_registration.participant.email}
                            </p>

                            <h4 className="travel-label">Passagerare</h4>

                            {passengers.map(participant => (
                                <p key={participant.email}>
                                    {participant.first_name}{" "}
                                    {participant.last_name},{" "}
                                    {participant.email}
                                </p>
                            ))}
                        </div>
                    );
                })}
            </div>
        );
    }

    return (
        <section className="match-page">
            <div className="match-page-header">
                <h2>Din samåkningsmatchning</h2>
            </div>

            {renderCarpoolSection(
                "Till eventet",
                toEventCarpools,
                toEventStatus,
                "TO_EVENT"
            )}

            {renderCarpoolSection(
                "Hem från eventet",
                fromEventCarpools,
                fromEventStatus,
                "FROM_EVENT"
            )}
        </section>
    );

}
