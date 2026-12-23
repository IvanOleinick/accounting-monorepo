// This entrypoint never loads .env, MONGO_URI, DB_NAME or the regular API settings.
export const demoDatabase = 'account_portfolio_demo';
export const lifetimeMs = 30 * 60 * 1000;

export function readDemoConfig(env = process.env) {
    const production = env.NODE_ENV === 'production';
    const port = Number(env.PORT || 5180);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid demo port');
    const uri = env.DEMO_MONGO_URI || '';
    if (!production) {
        if (env.RENDER || !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/account_portfolio_demo$/.test(uri)) {
            throw new Error('Expected a disposable local demo database');
        }
        return {uri, production, port, host: '127.0.0.1', clientOrigin: 'http://127.0.0.1:' + port};
    }
    const clientOrigin = env.RENDER_EXTERNAL_URL;
    if (env.RENDER !== 'true' || !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(clientOrigin)) {
        throw new Error('Expected a Render HTTPS origin');
    }
    const url = new URL(uri);
    const options = new Set(['retryWrites', 'w', 'appName', 'authSource']);
    if (url.protocol !== 'mongodb+srv:' || !url.username || !url.password ||
        !/^[a-z0-9.-]+\.mongodb\.net$/i.test(url.hostname) || url.port || url.hash ||
        url.pathname !== '/' + demoDatabase ||
        [...url.searchParams.keys()].some(key => !options.has(key))) {
        throw new Error('Expected an isolated Atlas demo database');
    }
    return {uri, production, port, host: '0.0.0.0', clientOrigin};
}
