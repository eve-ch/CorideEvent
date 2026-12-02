import express from 'express';
import path from 'node:path';
import { eventRoutes } from './routes/eventRoutes';
import { registerRoutes } from './routes/registerRoutes';
import { participantRoutes } from './routes/participantRoutes';
import { authRoutes } from './routes/authRoutes';
import 'dotenv/config';
import session from 'express-session';
import { matchRoutes,runMatchings } from './routes/matchRoutes';

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(express.json());

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
    throw new Error('SESSION_SECRET saknas i .env.');
}

app.use(
    session({
        name: 'coride.sid',
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: 'lax',
            secure: false, // Lokal körning på http://localhost.
            maxAge: 8 * 60 * 60 * 1000,
        },
    })
);

app.use('/api/auth', authRoutes);

// Backend för att hämta och skapa event.
app.use('/api/events', eventRoutes);
app.use('/api/events', registerRoutes);
app.use('/api/events', participantRoutes);
//Backend för matchning
app.use('/api/events', matchRoutes);

// Visar den färdigbyggda React-sidan.
const frontendPath = path.resolve(
    process.cwd(),
    'Frontend/react/dist'
);

app.use(express.static(frontendPath));

app.get('/', (_req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.get('/event/:shareToken', (_req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.get('/access/:token', (_req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.get('/access/:token/events', (_req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.get('/access/:token/events/:eventId', (_req, res) => {
    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.get('/admin', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    if (!req.session.organizerId) {
        res.redirect('/');
        return;
    }

    res.sendFile(path.join(frontendPath, 'index.html'));
});

app.listen(port, '127.0.0.1', () => {
    console.log(`React och backend körs på http://localhost:${port}`);
});


//------------------Till matchning----------------------------
let matchingIsRunning = false;

//se om matchning skett/sker eller ska ske
async function checkMatchings() {
    if (matchingIsRunning) {return;}
    matchingIsRunning = true;

    try {
        await runMatchings();
    } catch (error) {
        console.error('Kunde inte köra matchningen:', error);
    } finally {
        matchingIsRunning = false;
    }
}

//anropa direkt och sedan varje sekund så att matchning sker automatiskt när deadline passeras
if (process.env.NODE_ENV !== 'test') {
    void checkMatchings();

    setInterval(() => {
        void checkMatchings();
    }, 60_000);
}