import { Router } from 'express';
import { prisma } from '../prisma';
import { randomBytes } from 'node:crypto';
import { hashToken } from '../validation-and-services/tokenValidation';
import { encryptToken, decryptToken} from '../tokenEncryption';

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
                    application_deadline: true,
                },
            });

            if (!event) {
                res.status(404).json({
                    message: 'Eventet hittades inte.',
                });
                return;
            }

            // Kontrollera om anmälningstiden har gått ut
            if (new Date() >= event.application_deadline) {
                res.status(410).json({
                    message: 'Anmälningstiden har gått ut.',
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

                const personalLink = await transaction.personalAccessLink.findUnique({
                    where: {
                        participant_id: participant.id,
                    },
                });

                if (personalLink && personalLink.revoked_at !== null) {
                    return null;
                }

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


                let token: string;

                if (personalLink) {
                    // Återanvänd den befintliga länken
                    token = decryptToken(personalLink.encrypted_token);
                } else {
                    // Skapa en ny token
                    token = randomBytes(32).toString('hex');

                    const tokenHash = hashToken(token);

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

            if (result === null) {
                res.status(410).json({
                    message: 'Den personliga länken gäller inte längre.',
                });
                return;
            }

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
