import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidAccessToken, hashToken } from '../../Backend/src/validation-and-services/tokenValidation';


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

test('[ID: U-T15] returns the expected hash', () => {
    const result = hashToken('abc');

    assert.equal(
        result,
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
});