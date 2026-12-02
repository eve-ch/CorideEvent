import { Router } from 'express';
import { prisma } from '../prisma';
import { randomBytes, createHash } from 'node:crypto';
import { encryptToken, decryptToken} from '../tokenEncryption';
import { calculateAccessLinkExpiry } from '../validation-and-services/accessLinkValidation';

export const registerRoutes = Router();

registerRoutes.post(
    '/public/:shareToken/access-links',
    async (req, res) => {
        // Länkar får bara returneras direkt vid lokal testning.
        const localTesting =
            process.env.LOCAL_ACCESS_LINKS === 'true' &&
            process.env.NODE_ENV !== 'production';

        if (!localTesting) {
            res.status(503).json({
                message: 'Utskick av personliga länkar är inte aktiverat.',
            });
            return;
        }

        const body = req.body;

        if (
            !body ||
            typeof body.firstName !== 'string' ||
            typeof body.lastName !== 'string' ||
            typeof body.email !== 'string'
        ) {
            res.status(400).json({
                message: 'Ange förnamn, efternamn och mejladress.',
            });
            return;
        }

        const firstName = body.firstName.trim();
        const lastName = body.lastName.trim();
        const email = body.email.trim().toLowerCase();

        if (
            !firstName ||
            firstName.length > 100 ||
            !lastName ||
            lastName.length > 100 ||
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            res.status(400).json({
                message: 'Kontrollera namn och mejladress.',
            });
            return;
        }

        try {
            const event = await prisma.event.findUnique({
                where: {
                    share_token: req.params.shareToken,
                },
                select: {
                    id: true,
                    starts_at: true,
                },
            });

            if (!event) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            // Hämtar eventets datum
            const eventDate = new Intl.DateTimeFormat('sv-SE', {
                timeZone: 'Europe/Stockholm',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).format(event.starts_at);

            // Hämtar dagens datum
            const today = new Intl.DateTimeFormat('sv-SE', {
                timeZone: 'Europe/Stockholm',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).format(new Date());

            // Om dagens datum är senare än eventets datum nekas åtkosmt
            if (today > eventDate) {
                res.status(410).json({
                    message: 'Åtkomsten till eventet har upphört.',
                });
                return;
            }

            const result = await prisma.$transaction(async transaction => {
                const participant = await transaction.participant.upsert({
                    where: {
                        email,
                    },
                    update: {},
                    create: {
                        first_name: firstName,
                        last_name: lastName,
                        email,
                    },
                });

                // Koppla deltagaren till eventet
                await transaction.participantEvent.upsert({
                    where: {
                        participant_id_event_id: {
                            participant_id: participant.id,
                            event_id: event.id,
                        },
                    },
                    update: {},
                    create: {
                        participant_id: participant.id,
                        event_id: event.id,
                    },
                });

                // Kontrollera om deltagaren redan har en personlig länk
                let personalLink = await transaction.personalAccessLink.findUnique({
                    where: {
                        participant_id: participant.id,
                    },
                });

                let token: string;

                if (personalLink) {
                    // Återanvänd den befintliga länken
                    token = decryptToken(personalLink.encrypted_token);
                } else {
                    // Skapa en ny token
                    token = randomBytes(32).toString('hex');

                    const tokenHash = createHash('sha256')
                        .update(token)
                        .digest('hex');

                    const encryptedToken = encryptToken(token);

                    await transaction.personalAccessLink.create({
                        data: {
                            participant_id: participant.id,
                            token_hash: tokenHash,
                            encrypted_token: encryptedToken,
                        },
                    });
                }

                return { token };
            });

            res.setHeader('Cache-Control', 'no-store');

            res.status(201).json({
                message: 'Din personliga länk har skapats.',
                accessPath: `/access/${result.token}`,
            });
        } catch (error) {
            console.error('Kunde inte skapa personlig länk:', error);

            res.status(500).json({
                message: 'Kunde inte skapa den personliga länken.',
            });
        }
    }
);
