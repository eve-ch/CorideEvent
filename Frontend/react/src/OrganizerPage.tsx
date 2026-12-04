import { useEffect, useState } from 'react';
import './OrganizerPage.css';
import EventForm from './EventForm';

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
        id:string;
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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadEvents() {

      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/events', {
          signal: controller.signal,
        });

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

    return () => controller.abort();
  }, [reload]);

  async function copyEventLink() {
    if (!selectedEvent) return;

    const link =
        `${window.location.origin}/event/${selectedEvent.share_token}`;

    setCopyMessage('');

    try {
      await navigator.clipboard.writeText(link);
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

    const confirmed = window.confirm(`Vill du ta bort "${selectedEvent.name}"?`);

    if (!confirmed) {
      return;
    }
    setDeleteError('');
    try {
      const response = await fetch(`/api/events/${encodeURIComponent(selectedEvent.id)}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        setDeleteError(data.message || 'Kunde inte ta bort eventet.');
        return;
      }

      setSelectedEvent(null);
      setMessage('Eventet har tagits bort.');
      setReload(value => value + 1);
    } catch {
      setDeleteError('Kunde inte ansluta till servern.');
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
      });

      if (!response.ok) {
        setError('Kunde inte logga ut. Försök igen.');
        return;
      }

      window.location.replace('/');
    } catch {
      setError('Kunde inte kontakta servern för att logga ut.');
    }
  }

  return (
      <div className="app">
        <header>
          <div className="logo">
            CO<span>R</span>IDE
          </div>
          <span className="organizer-label">Arrangör</span>
          <button type="button" className="secondary-button logout-button" onClick={handleLogout}>Logga ut</button>
        </header>

        <div className="page-title">
          <h1>
            {showForm ? 'Skapa event'
                : selectedEvent
                    ? editing ?
                        'Redigera event' : 'Eventinformation'
                : 'Admin – Mina event'}
          </h1>
        </div>

        <main>
          {selectedEvent ? (
              <>
                <button
                    className="secondary-button"
                    onClick={() => {
                      setSelectedEvent(null);
                      setEditing(false);
                      setDeleteError('');
                    }}
                >
                  ← Mina event
                </button>

                {editing? (
                    <article className="event-card detail-card">
                      <h2>Redigera event</h2>
                      <EventForm event = {selectedEvent}
                                 onSaved={() => {
                                     setEditing(false);
                      setSelectedEvent(null);
                      setMessage('Ändringar har sparats.');
                      setReload(value => value + 1);
                      }}
                      onCancel={() =>{
                      setEditing(false);
                      }}
                      />
                    </article>
                    ): (
                <article className="event-card detail-card">
                  <h2>{selectedEvent.name}</h2>

                  <p className="event-description">
                    {selectedEvent.description || 'Ingen beskrivning angiven.'}
                  </p>

                  <dl>
                    <dt>Plats</dt>
                    <dd>{selectedEvent.event_location}</dd>

                    <dt>Start</dt>
                    <dd>{formatDate(selectedEvent.starts_at)}</dd>

                    <dt>Sista anmälan</dt>
                    <dd>{formatDate(selectedEvent.application_deadline)}</dd>

                    <dt>Matchning</dt>
                    <dd>
                      {selectedEvent.matching_status === 'NOT_STARTED'
                          ? 'Inte påbörjad'
                          : selectedEvent.matching_status}
                    </dd>

                    <dt>Länk till eventet</dt>
                    <dd className="event-share">
                      <input aria-label="Länk till eventet" type="text" readOnly
                          value={
                            `${window.location.origin}/event/${selectedEvent.share_token}`
                          }
                          onFocus={e => e.currentTarget.select()}
                      />

                      <button type="button" className="secondary-button" onClick={copyEventLink}>Kopiera</button>
                      {copyMessage && <p role="status">{copyMessage}</p>}
                    </dd>
                  </dl>
                  {deleteError && (
                      <p className="error" role="alert">
                        {deleteError}
                      </p>
                  )}
                  <div className="event-actions">
                    <button type="button" className="secondary-button" onClick={() => {
                    setDeleteError('');
                    setEditing(true);
                    }}
                    >
                        Redigera
                      </button>
                    <button type="button" className="secondary-button" onClick={deleteEvent}>
                      Ta bort
                    </button>
                  </div>
                </article>
                )}
              </>): showForm ? (
              <EventForm
                  onSaved={() => {
                    setShowForm(false);
                    setMessage('Eventet har sparats i databasen.');
                    setReload(value => value + 1);
                  }}
                  onCancel={() => {
                    setShowForm(false);
                    setReload(value => value + 1);
                  }}
              />
          ) : (
              <>
                <button
                    className="primary-button"
                    onClick={() => {
                      setMessage('');
                      setShowForm(true);
                    }}
                >
                  + Skapa nytt event
                </button>

                {message && <p role="status">{message}</p>}

                <h2 className="section-label">SKAPADE EVENT</h2>

                {loading && <p role="status">Hämtar event...</p>}

                {error && (
                    <div>
                      <p className="error" role="alert">{error}</p>
                      <button
                          className="secondary-button"
                          onClick={() => setReload(value => value + 1)}
                      >
                        Försök igen
                      </button>
                    </div>
                )}

                {!loading && !error && events.length === 0 && (
                    <p>Inga event ännu.</p>
                )}

                {!loading && !error && events.map(event => (
                    <article className="event-card" key={event.id}>
                      <h2>{event.name}</h2>

                      <p>Datum: {formatDate(event.starts_at)}</p>
                      <p>Plats: {event.event_location}</p>

                        <span
                            className={
                                now <= Date.parse(event.application_deadline)
                                    ? 'badge badge-open'
                                    : 'badge badge-closed'
                            }
                        >
                         {now <= Date.parse(event.application_deadline)
                          ? 'Anmälan öppen'
                          : 'Anmälan stängd'}
                        </span>

                      <p className="deadline">
                        Sista anmälan:{' '}
                        {formatDate(event.application_deadline)}
                      </p>

                      <button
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
      </div>
  );
}

export default OrganizerPage;

