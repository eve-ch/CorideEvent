//import ParticipantForm from './ParticipantForm';
import type { ReactNode } from 'react';

type ParticipantPageProps = {
    token: string;
    firstName?: string;
    event?: {
        name: string;
        description: string | null;
        event_location: string;
        starts_at: string;
        application_deadline: string;
    };
    children: ReactNode;
};

function formatDate(value: string) {
    return new Intl.DateTimeFormat('sv-SE', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

function ParticipantPage({token, firstName, event, children,}: ParticipantPageProps) {
    return (
        <div className="app">
            <header className="participant-page-header">
                <div className="logo">
                    CO<span>R</span>IDE
                </div>

                <span className="organizer-label">
                    Deltagare
                </span>
            </header>

            <div className="page-title">
                <h1>Anmälan till event</h1>
            </div>

            <main>
                <div className="back-button-container">
                    <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                            window.location.href = `/access/${encodeURIComponent(token)}`;
                        }}
                    >
                        ← Mina event
                    </button>
                </div>

                {firstName && <h2>Hej {firstName}!</h2>}

                {event && (

                <article className="event-card detail-card">
                    <h2>{event.name}</h2>

                    <p className="event-description">
                        {event.description || 'Ingen beskrivning angiven.'}
                    </p>

                    <dl>
                        <dt>Plats</dt>
                        <dd>{event.event_location}</dd>

                        <dt>Datum</dt>
                        <dd>{formatDate(event.starts_at)}</dd>

                        <dt>Sista anmälan</dt>
                        <dd>{formatDate(event.application_deadline)}</dd>
                    </dl>
                </article>
                )}

                {children}
            </main>
        </div>
    );
}

export default ParticipantPage;