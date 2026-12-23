import {randomUUID} from 'node:crypto';
import {describe, expect, test} from '@jest/globals';
import {readDemoConfig} from '../src/demo/config.js';
import {authLimit} from '../src/middlewares/limit.middleware.js';
import {sessionCookies} from '../src/session.js';

const local = 'mongodb://127.0.0.1:27018/account_portfolio_demo';
// This fixture only exercises URL validation. No connection is made.
function atlasUri({username = 'test-user', password = randomUUID()} = {}) {
    const url = new URL('mongodb+srv://cluster.example.mongodb.net/account_portfolio_demo');
    url.username = username;
    url.password = password;
    url.searchParams.set('retryWrites', 'true');
    url.searchParams.set('w', 'majority');
    return url.href;
}

const hosted = {
    NODE_ENV: 'production', RENDER: 'true', PORT: '10000',
    RENDER_EXTERNAL_URL: 'https://portfolio-preview.onrender.com',
    DEMO_MONGO_URI: atlasUri()
};

describe('Portfolio demo guardrails', () => {
    test('local binding and origin ignore regular account settings', () => {
        expect(readDemoConfig({DEMO_MONGO_URI: local, HOST: '0.0.0.0', DB_NAME: 'users'}))
            .toMatchObject({host: '127.0.0.1', clientOrigin: 'http://127.0.0.1:5180', uri: local});
    });
    test('requires an explicit demo URI even when a regular database is configured', () => {
        expect(() => readDemoConfig({MONGO_URI: local})).toThrow();
    });
    test('a local run cannot use a hosted connection', () => {
        expect(() => readDemoConfig({DEMO_MONGO_URI: hosted.DEMO_MONGO_URI})).toThrow();
    });
    test('accepts Render HTTPS and the dedicated Atlas database', () => {
        expect(readDemoConfig(hosted)).toMatchObject({
            clientOrigin: hosted.RENDER_EXTERNAL_URL, production: true, port: 10000
        });
    });
    test.each([
        {RENDER_EXTERNAL_URL: 'http://portfolio-preview.onrender.com'},
        {NODE_ENV: 'development', DEMO_MONGO_URI: local},
        {DEMO_MONGO_URI: local},
        {DEMO_MONGO_URI: hosted.DEMO_MONGO_URI.replace('account_portfolio_demo', 'main')},
        {DEMO_MONGO_URI: hosted.DEMO_MONGO_URI + '&tls=false'},
        {DEMO_MONGO_URI: hosted.DEMO_MONGO_URI + '&tlsAllowInvalidCertificates=true'},
        {DEMO_MONGO_URI: atlasUri({username: '', password: ''})},
        {DEMO_MONGO_URI: atlasUri({username: ''})},
        {DEMO_MONGO_URI: atlasUri({password: ''})}
    ])('rejects invalid hosted configuration %#', overrides => {
        expect(() => readDemoConfig({...hosted, ...overrides})).toThrow();
    });
    test.each(['demo_session', 'demo_browser'])('sets a host-only secure cookie for %s', name => {
        const cookies = sessionCookies(true, name);
        cookies.set({cookie: (key, token, options) => {
            expect(key).toBe('__Host-' + name);
            expect(options).toEqual({secure: true, httpOnly: true, sameSite: 'strict', path: '/', maxAge: 5000});
        }}, 'sample', 5000);
    });
    test('counts successful requests against the shared demo budget', () => {
        const check = authLimit({countAll: true, keyOf: () => 'all', limit: 1});
        const res = {set() {}};
        check({ip: '127.0.0.1'}, res, () => {});
        expect(() => check({ip: '127.0.0.2'}, res, () => {})).toThrow(expect.objectContaining({status: 429}));
    });
});
