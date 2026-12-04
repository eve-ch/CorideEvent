export function isEventDayPassed(startsAt: Date): boolean {

    // Kontrollera om eventdagen har passerat
    const now = new Date();

    const eventDate = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Stockholm',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(startsAt);

    const today = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Stockholm',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now);

    return today > eventDate;
}