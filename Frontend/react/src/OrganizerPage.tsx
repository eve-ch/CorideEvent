import {useCallback, useEffect, useState,} from 'react';
import './OrganizerPage.css';
import EventForm from './EventForm';
import ConfirmationDialog from './ConfirmationDialog';

type EventData = {
  id: string;
  name: string;
  description: string | null;
  event_location: string;
  starts_at: string;
  application_deadline: string;
  matching_status: string;
  share_token: string;
  travel_options: {
    id: string;
    place_name: string;
    departure_time: string;
    direction: string;
  }[];
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

type OrganizerParticipant = {
  first_name: string;
  last_name: string;
  email: string;
};

type OrganizerCarpool = {
  id: string;
  driver_registration: {
    participant: OrganizerParticipant;
    travel_option: {
      place_name: string;
      departure_time: string;
      direction: string;
    };
  };
  passengers: {
    passenger_registration: {
      participant: OrganizerParticipant;
    };
  }[];
};

type OrganizerMatchResponse = {
  matching_status: "NOT_STARTED" | "COMPLETED";
  carpools: OrganizerCarpool[];
};

function OrganizerMatches({ eventId }: { eventId: string }) {
  const [carpools, setCarpools] = useState<OrganizerCarpool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadMatches() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
            `/api/events/${eventId}/matches`,
            { signal: controller.signal, cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Kunde inte hämta matchningarna.");
        }

        const data: OrganizerMatchResponse = await response.json();

        if (!controller.signal.aborted) {
          setCarpools(data.carpools);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError("Det gick inte att hämta samåkningarna.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadMatches();

    return () =>
        controller.abort();
  }, [eventId]);

  if (loading) {
    return <p>Hämtar samåkningar...</p>;
  }

  if (error) {
    return <p className="error" role="alert">{error}</p>;
  }

  const toEvent = carpools.filter(
      carpool =>
          carpool.driver_registration.travel_option.direction === "TO_EVENT"
  );

  const fromEvent = carpools.filter(
      carpool =>
          carpool.driver_registration.travel_option.direction === "FROM_EVENT"
  );

  function renderDirection(
      title: string,
      directionCarpools: OrganizerCarpool[]
  ) {
    return (
        <section className="organizer-match-section">
          <div className="organizer-match-heading">
            <h3>{title}</h3>

            <span className="organizer-match-count">
                        {directionCarpools.length}{' '}
              matchningar
                    </span>
          </div>

          {directionCarpools.length === 0 ? (
              <p className="organizer-no-matches">
                Inga samåkningar har skapats för denna riktning.
              </p>
          ) : (
              directionCarpools.map(carpool => {
                const driver =
                    carpool.driver_registration.participant;

                const travel =
                    carpool.driver_registration.travel_option;

                return (
                    <article
                        className="organizer-carpool-card"
                        key={carpool.id}
                    >
                      <h4>Samåkningsgrupp</h4>

                      <div className="organizer-carpool-group">
                        <strong>Förare</strong>

                        <p>
                          {driver.first_name}{' '}
                          {driver.last_name},{' '}
                          {driver.email}
                        </p>
                      </div>

                      <div className="organizer-carpool-group">
                        <strong>
                          Passagerare (
                          {
                            carpool.passengers
                                .length
                          }
                          )
                        </strong>

                        {carpool.passengers.length === 0 ? (
                            <p>Inga passagerare.</p>
                        ) : (
                            carpool.passengers.map(passenger => {
                              const participant =
                                  passenger.passenger_registration.participant;

                                  return (
                                      <div
                                          key={
                                            participant.email
                                          }
                                      >
                                        <p>
                                          {
                                            participant.first_name
                                          }{' '}
                                          {
                                            participant.last_name
                                          }
                                          ,{' '}
                                          {
                                            participant.email
                                          }
                                        </p>
                                      </div>
                                  );
                                }
                            )
                        )}
                      </div>

                      <div className="organizer-carpool-travel">
                        <p>
                          <strong>Avreseplats:</strong>{" "}
                          {travel.place_name}
                        </p>

                        <p>
                          <strong>Avresetid:</strong>{" "}
                          {formatDate(travel.departure_time)}
                        </p>
                      </div>
                    </article>
                );
              })
          )}
        </section>
    );
  }


  return (
      <div className="organizer-matches">
        <h2>Samåkningsmatchningar</h2>

        <p className="organizer-match-summary">
          Totalt {carpools.length} samåkningar för eventet.
        </p>

        {renderDirection(
            'Till eventet',
            toEvent
        )}

        {renderDirection(
            'Hem från eventet',
            fromEvent
        )}
      </div>
  );
}

function OrganizerPage() {
  const [events, setEvents] = useState<EventData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [copyMessage, setCopyMessage] = useState('');

  const closeConfirmation =
      useCallback(() => {
        setMessage('');
      }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () =>
        window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadEvents() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(
            '/api/events',
            {
              signal:
              controller.signal,
            }
        );

        if (!response.ok) {
          throw new Error('Kunde inte hämta event.');
        }

        const data: EventData[] = await response.json();

        if (!controller.signal.aborted) {
          setEvents(data);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError('Kunde inte hämta event. Kontrollera servern.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadEvents();

    return () =>
        controller.abort();
  }, [reload]);

  async function copyEventLink() {
    if (!selectedEvent) {
      return;
    }

    const link =
        `${window.location.origin}/event/` +
        selectedEvent.share_token;

    setCopyMessage('');

    try {
      await navigator.clipboard.writeText(
          link
      );

      setCopyMessage('Eventlänken har kopierats.');
    } catch {
      setCopyMessage(
          'Kunde inte kopiera automatiskt. Markera länken och kopiera den.'
      );
    }
  }

  async function deleteEvent() {
    if (!selectedEvent) {
      return;
    }

    const confirmed = window.confirm(
        `Vill du ta bort "${selectedEvent.name}"?`
    );

    if (!confirmed) {
      return;
    }

    setDeleteError('');

    try {
      const response = await fetch(
          `/api/events/${encodeURIComponent(
              selectedEvent.id
          )}`,
          {
            method: 'DELETE',
          }
      );

      if (!response.ok) {
        const data = await response.json();
        setDeleteError(data.message || 'Kunde inte ta bort eventet.');
        return;
      }

      setSelectedEvent(null);
      setEditing(false);
      setCopyMessage('');
      setMessage('Eventet har tagits bort.');
      setReload(
          value => value + 1
      );
    } catch {
      setDeleteError('Kunde inte ansluta till servern.');
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch(
          '/api/auth/logout',
          {
            method: 'POST',
          }
      );

      if (!response.ok) {
        setError('Kunde inte logga ut. Försök igen.');
        return;
      }

      window.location.replace('/');
    } catch {
      setError('Kunde inte kontakta servern för att logga ut.');
    }
  }
  const selectedEventDeadlinePassed = selectedEvent !== null &&
      now >= Date.parse(
          selectedEvent.application_deadline
      );
  return (
      <div className="app">
        <header>
          <div className="logo">
            CO<span>R</span>IDE
          </div>

          <span className="organizer-label">
                    Arrangör
                </span>

          <button
              type="button"
              className="secondary-button logout-button"
              onClick={handleLogout}
          >
            Logga ut
          </button>
        </header>

        <div className="page-title">
          <h1>
            {showForm
                ? 'Skapa event'
                : selectedEvent
                    ? editing
                        ? 'Redigera event'
                        : 'Eventinformation'
                    : 'Admin – Mina event'}
          </h1>
        </div>

        <main>
          {selectedEvent ? (
              <>
                <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setSelectedEvent(null);
                      setEditing(false);
                      setDeleteError('');
                      setCopyMessage('');
                    }}
                >
                  ← Mina event
                </button>

                {editing ? (
                    <article className="event-card detail-card">
                      <h2>
                        Redigera event
                      </h2>

                      <EventForm
                          event={selectedEvent}
                          onSaved={() => {
                            setEditing(false);
                            setSelectedEvent(null);
                            setMessage('Ändringarna har sparats.');

                            setReload(
                                value => value + 1
                            );
                          }}
                          onCancel={() => {
                            setEditing(false);
                          }}
                      />
                    </article>
                ) : (
                    <article className="event-card detail-card">
                      <h2>
                        {selectedEvent.name}
                      </h2>

                      <p className="event-description">
                        {selectedEvent.description || 'Ingen beskrivning angiven.'}
                      </p>

                      <dl>
                        <dt>Plats</dt>
                        <dd>
                          {
                            selectedEvent.event_location
                          }
                        </dd>

                        <dt>Start</dt>
                        <dd>
                          {formatDate(
                              selectedEvent.starts_at
                          )}
                        </dd>

                        <dt>
                          Sista anmälan
                        </dt>
                        <dd>
                          {formatDate(
                              selectedEvent.application_deadline
                          )}
                        </dd>

                        <dt>
                          Matchning
                        </dt>
                        <dd>
                          {selectedEvent.matching_status ===
                          'NOT_STARTED'
                              ? 'Inte påbörjad'
                              : selectedEvent.matching_status ===
                              'COMPLETED'
                                  ? 'Genomförd'
                                  : selectedEvent.matching_status}
                        </dd>

                        <dt>
                          Länk till eventet
                        </dt>

                        <dd className="event-share">
                          <input
                              aria-label="Länk till eventet"
                              type="text"
                              readOnly
                              value={
                                  `${window.location.origin}` +
                                  `/event/` +
                                  selectedEvent.share_token
                              }
                              onFocus={event =>
                                  event.currentTarget.select()
                              }
                          />

                          <button
                              type="button"
                              className="secondary-button"
                              onClick={copyEventLink}
                          >
                            Kopiera
                          </button>

                          {copyMessage && (
                              <p role="status">
                                {copyMessage}
                              </p>
                          )}
                        </dd>
                      </dl>

                      {deleteError && (
                          <p
                              className="error"
                              role="alert"
                          >
                            {deleteError}
                          </p>
                      )}

                      {selectedEventDeadlinePassed && (
                          <p className="notice">
                            Sista anmälningsdagen har passerat.
                            Eventet kan inte längre redigeras.
                          </p>
                      )}

                      <div className="event-actions">
                        {!selectedEventDeadlinePassed && (
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() => {
                                  setDeleteError('');
                                  setEditing(true);
                                }}
                            >
                              Redigera
                            </button>
                        )}

                        <button
                            type="button"
                            className="secondary-button"
                            onClick={deleteEvent}
                        >
                          Ta bort
                        </button>
                      </div>
                    </article>
                )}

                <section className="event-card match-status-card">
                  <OrganizerMatches
                      eventId={selectedEvent.id}
                  />
                </section>
              </>
          ) : showForm ? (
              <EventForm
                  onSaved={() => {
                    setShowForm(false);
                    setMessage('Eventet har skapats.');
                    setReload(
                        value => value + 1
                    );
                  }}
                  onCancel={() => {
                    setShowForm(false);
                  }}
              />
          ) : (
              <>
                <button
                    type="button"
                    className="primary-button"
                    onClick={() => {
                      setMessage('');
                      setShowForm(true);
                    }}
                >
                  + Skapa nytt event
                </button>

                <h2 className="section-label">
                  SKAPADE EVENT
                </h2>

                {loading && (
                    <p role="status">
                      Hämtar event...
                    </p>
                )}

                {error && (
                    <div>
                      <p
                          className="error"
                          role="alert"
                      >
                        {error}
                      </p>

                      <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                              setReload(
                                  value => value + 1
                              )
                          }
                      >
                        Försök igen
                      </button>
                    </div>
                )}

                {!loading &&
                    !error &&
                    events.length === 0 && (
                        <p>
                          Inga event ännu.
                        </p>
                    )}

                {!loading &&
                    !error &&
                    events.map(event => (
                        <article
                            className="event-card"
                            key={event.id}
                        >
                          <h2>
                            {event.name}
                          </h2>

                          <p>
                            Datum:{' '}
                            {formatDate(
                                event.starts_at
                            )}
                          </p>

                          <p>
                            Plats:{' '}
                            {
                              event.event_location
                            }
                          </p>

                          <span
                              className={
                                now <=
                                Date.parse(
                                    event.application_deadline
                                )
                                    ? 'badge badge-open'
                                    : 'badge badge-closed'
                              }
                          >
                                        {now <=
                                        Date.parse(
                                            event.application_deadline
                                        )
                                            ? 'Anmälan öppen'
                                            : 'Anmälan stängd'}
                                    </span>

                          <p className="deadline">
                            Sista anmälan:{' '}
                            {formatDate(
                                event.application_deadline
                            )}
                          </p>

                          <button
                              type="button"
                              className="secondary-button"
                              onClick={() => {
                                setMessage('');
                                setCopyMessage('');
                                setSelectedEvent(event);
                              }}
                          >
                            Visa event →
                          </button>
                        </article>
                    ))}
              </>
          )}
        </main>

        <ConfirmationDialog
            message={message}
            onClose={closeConfirmation}
        />
      </div>
  );
}

export default OrganizerPage;