export function readConfig(env = process.env) {
    const port = Number(env.PORT || 8080);
    const production = env.NODE_ENV === 'production';
    const clientOrigin = env.CLIENT_ORIGIN || 'http://localhost:5173';
    const url = new URL(clientOrigin);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
    if (!/^mongodb(?:\+srv)?:\/\//.test(env.MONGO_URI || '')) throw new Error('Invalid MONGO_URI');
    if (url.origin !== clientOrigin || !['http:', 'https:'].includes(url.protocol) ||
        (url.protocol !== 'https:' && (production || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
        throw new Error('Invalid CLIENT_ORIGIN');
    }
    return {
        port, production, clientOrigin, secureCookies: url.protocol === 'https:',
        host: env.HOST || '127.0.0.1', uri: env.MONGO_URI, dbName: env.DB_NAME || 'java61'
    };
}
