// This sample is public. The server isolates each browser using a separate HttpOnly cookie.
export const demo = import.meta.env.VITE_DEMO === 'true'
export const sample = {
    login: 'alex.demo',
    password: 'Demo-Morgan-2026',
    firstName: 'Alex',
    lastName: 'Morgan',
}

export function demoDeadline(response: Response) {
    if (!demo) return null
    const expires = Date.parse(response.headers.get('X-Demo-Expires-At') ?? '')
    if (!Number.isFinite(expires)) return null
    // Measure remaining time against the server clock if the browser clock differs.
    const now = Date.parse(response.headers.get('Date') ?? '')
    return Number.isFinite(now) ? Date.now() + expires - now : expires
}
