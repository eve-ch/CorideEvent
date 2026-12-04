export function isValidAccessToken(token: string): boolean {
    return /^[a-f0-9]{64}$/.test(token);
}
