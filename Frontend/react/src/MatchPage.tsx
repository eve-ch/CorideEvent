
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
    carpools: MatchedCarpool[];
};

type MatchPageProps = {
    token: string;
    eventId: string;
    compact?: boolean;
};

type DisplayStatus = "PENDING" | "CONFIRMED" | "NOT_FOUND";

function getDisplayStatus(match: MatchResponse): DisplayStatus {
    if (match.matching_status !== "COMPLETED") {
        return "PENDING";
    }

    const hasMatch = match.carpools.some(
        (carpool) => carpool.passengers.length > 0
    );

    return hasMatch ? "CONFIRMED" : "NOT_FOUND";
}

function getStatusText(status: DisplayStatus) {
    switch (status) {
        case "PENDING":
            return "Matchning pågår";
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
    return (
        <section className="match-page">
            <div className="match-page-header">
                <h2>Din samåkningsmatchning</h2>

                <p className={`match-status ${status.toLowerCase().replace("_", "-")}`}>
                    {getStatusText(status)}
                </p>
            </div>

            {status === "PENDING" && (
                <p>Vi arbetar med att hitta en matchning åt dig.</p>
            )}

            {status === "NOT_FOUND" && (
                <p>Tyvärr hittades ingen matchning för din resa.</p>
            )}

            {status === "CONFIRMED" && (() => {
                const myCarpool = match.carpools[0];

                const passengers = myCarpool.passengers.map(
                    passenger => passenger.passenger_registration.participant
                );

                return (
                    <div className="match-list">
                        <div className="matched-carpool">

                            <p>
                                <strong className="travel-label">
                                    Avreseplats:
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
                    </div>
                );
            })()}
        </section>
    );
}
