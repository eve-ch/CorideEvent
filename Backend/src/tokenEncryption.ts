import {
    createCipheriv,
    createDecipheriv,
    randomBytes,
} from 'node:crypto';

const algorithm = 'aes-256-gcm';

// Hämtar krypteringsnyckeln från .env
function getEncryptionKey(): Buffer {
    const key = process.env.ACCESS_TOKEN_ENCRYPTION_KEY;

    if (!key || !/^[0-9a-f]{64}$/i.test(key)) {
        throw new Error(
            'ACCESS_TOKEN_ENCRYPTION_KEY måste vara en hexadecimal nyckel på 32 bytes.'
        );
    }

    return Buffer.from(key, 'hex');
}

// Krypterar token så att den sparas säkert i databasen
export function encryptToken(token: string): string {
    const iv = randomBytes(12);

    const cipher = createCipheriv(
        algorithm,
        getEncryptionKey(),
        iv
    );

    const encrypted = Buffer.concat([
        cipher.update(token, 'utf8'),
        cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
        iv.toString('hex'),
        authTag.toString('hex'),
        encrypted.toString('hex'),
    ].join(':');
}

// Dekrypterar token igen när du behöver återanvända deltagarens befintliga personliga länk,
// dvs tar den krypterade texten och får tillbaka originaltoken
export function decryptToken(encryptedToken: string): string {
    const [ivHex, authTagHex, encryptedHex] = encryptedToken.split(':');

    if (!ivHex || !authTagHex || !encryptedHex) {
        throw new Error('Ogiltigt krypterat tokenformat.');
    }

    const decipher = createDecipheriv(
        algorithm,
        getEncryptionKey(),
        Buffer.from(ivHex, 'hex')
    );

    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

    return Buffer.concat([
        decipher.update(Buffer.from(encryptedHex, 'hex')),
        decipher.final(),
    ]).toString('utf8');
}