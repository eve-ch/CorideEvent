
//Validation for links used in registerRoutes.ts, participantRoutes and tested in accessLink.test.ts

import {createHash} from "node:crypto";

type AccessLinkDates = {
    expires_at: Date;
    revoked_at: Date | null;
};

// TODO: När gemensamma länkar införs, kontrollera dessa valideringar.
// Byt till ett tydligare namn efter ändring, t.ex calculateEventAccessExpiry
// Datumet ska begränsa åtkomsten till ett event, inte den gemensamma länken.
// Använd gränsen både i t.ex eventlistan och vid direkt åtkomst till eventet.
export function calculateAccessLinkExpiry(startsAt: Date): Date {
    return new Date(
        startsAt.getTime() + 7 * 24 * 60 * 60 * 1000
    );
}

export function isValidAccessToken(token: string): boolean {
    return /^[a-f0-9]{64}$/.test(token);
}

export function isAccessLinkExpired(
    link: AccessLinkDates,
    now: Date
): boolean {
    return link.revoked_at !== null || link.expires_at <= now;
}

export function hashToken(token: string): string {
    return createHash('sha256')
        .update(token)
        .digest('hex');
}