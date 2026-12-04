// Hämta dagens datum och eventets datum
function getEventDates(startsAt: Date) {
    const formatDate = (date: Date) =>
        new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Europe/Stockholm',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(date);

    const eventDate = formatDate(startsAt);
    const today = formatDate(new Date());

    return { eventDate, today };
}


// Kontrollera om eventdagen har passerat
export function isEventDayPassed(startsAt: Date): boolean {
    const { eventDate, today } = getEventDates(startsAt);

    return today > eventDate;
}


// Kontrollera och ta bort om eventet har gått sju dagar från Mina event
export function isEventExpiredFromMyEvents(startsAt: Date): boolean {
    const { eventDate, today } = getEventDates(startsAt);

    // Beräkna sista dagen som eventet ska visas på Mina event
    const [year, month, day] = eventDate.split('-').map(Number);

    const lastVisibleDate = new Date(
        Date.UTC(year, month - 1, day + 7)
    ).toISOString().slice(0, 10);

    return today > lastVisibleDate;
}