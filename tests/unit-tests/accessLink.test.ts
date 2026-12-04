import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidAccessToken} from '../../Backend/src/validation-and-services/accessLinkValidation';


test('[ID: U-T14] checks access token format', () => {
    const cases = [
        { token: '0123456789abcdef'.repeat(4), expected: true },
        { token: '', expected: false },
        { token: 'a'.repeat(63), expected: false },
        { token: 'a'.repeat(65), expected: false },
        { token: 'g'.repeat(64), expected: false },
        { token: 'A'.repeat(64), expected: false },
        { token: ' '.repeat(64), expected: false },
    ];

    for (const { token, expected } of cases) {
        assert.equal(isValidAccessToken(token), expected, `Fel resultat för token ${JSON.stringify(token)}.`);
    }
});