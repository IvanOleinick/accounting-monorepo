import {createHash, randomBytes} from 'node:crypto';

const lifetime = 8 * 60 * 60 * 1000;
const hash = token => createHash('sha256').update(token).digest('hex');

export function issueToken() {
    const token = randomBytes(32).toString('hex');
    return {token, digest: hash(token)};
}

export function createSession() {
    const {token, digest} = issueToken();
    return {
        token,
        fields: {sessionHash: digest, sessionExpiresAt: new Date(Date.now() + lifetime)}
    };
}

export function sessionCookies(secure, key = 'account_session') {
    const name = secure ? '__Host-' + key : key;
    const options = {httpOnly: true, sameSite: 'strict', secure, path: '/'};
    return {
        read(req) {
            const prefix = name + '=';
            const pair = (req.get('Cookie') || '').split(';').map(part => part.trim())
                .find(part => part.startsWith(prefix));
            const token = pair?.slice(prefix.length);
            return token && /^[a-f0-9]{64}$/.test(token) ? hash(token) : null;
        },
        set(res, token, maxAge = lifetime) {
            res.cookie(name, token, {...options, maxAge});
        },
        clear(res) {
            res.clearCookie(name, options);
        }
    };
}
