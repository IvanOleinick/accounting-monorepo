import {createHash, randomBytes} from 'node:crypto';

const lifetime = 8 * 60 * 60 * 1000;
const hash = token => createHash('sha256').update(token).digest('hex');

export function createSession() {
    const token = randomBytes(32).toString('hex');
    return {
        token,
        fields: {sessionHash: hash(token), sessionExpiresAt: new Date(Date.now() + lifetime)}
    };
}

export function sessionCookies(secure) {
    const name = secure ? '__Host-account_session' : 'account_session';
    const options = {httpOnly: true, sameSite: 'strict', secure, path: '/'};
    return {
        read(req) {
            const prefix = name + '=';
            const pair = (req.get('Cookie') || '').split(';').map(part => part.trim())
                .find(part => part.startsWith(prefix));
            const token = pair?.slice(prefix.length);
            return token && /^[a-f0-9]{64}$/.test(token) ? hash(token) : null;
        },
        set(res, token) {
            res.cookie(name, token, {...options, maxAge: lifetime});
        },
        clear(res) {
            res.clearCookie(name, options);
        }
    };
}
