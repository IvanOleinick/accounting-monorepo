// Exercise express-style middleware directly. No listener, database or .env is needed.
import {EventEmitter} from 'node:events';
import {afterEach, describe, expect, jest, test} from '@jest/globals';
import {readConfig} from '../src/config/config.js';
import {ADMIN, MODERATOR, USER} from '../src/config/constants.js';
import {browserPolicy} from '../src/config/corsOptions.js';
import {HttpError} from '../src/errors.js';
import requireAuth from '../src/middlewares/authentication.middleware.js';
import auth from '../src/middlewares/authorization.middleware.js';
import handleError from '../src/middlewares/error.middleware.js';
import {authLimit} from '../src/middlewares/limit.middleware.js';
import validate from '../src/middlewares/validation.middleware.js';
import UserAccount from '../src/models/userAccount.model.js';
import postService from '../src/services/post.service.js';
import {createSession, sessionCookies} from '../src/session.js';

const origin = 'http://localhost:5174';
const eightHours = 8 * 60 * 60 * 1000;
const statusError = status => expect.objectContaining({status});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
});

describe('Configuration and browser policy', () => {
    const env = {MONGO_URI: 'mongodb://127.0.0.1:27017/test', CLIENT_ORIGIN: origin};

    test('local defaults and an explicit database name', () => {
        expect(readConfig({...env, DB_NAME: 'fixture'})).toMatchObject({
            host: '127.0.0.1', port: 8080, dbName: 'fixture', secureCookies: false, clientOrigin: origin
        });
    });

    test('HTTPS enables secure cookies in production', () => {
        expect(readConfig({...env, NODE_ENV: 'production', CLIENT_ORIGIN: 'https://app.example.org'}))
            .toMatchObject({production: true, secureCookies: true});
    });

    test.each([
        [{PORT: '0'}, 'PORT'], [{PORT: '65536'}, 'PORT'], [{PORT: '7.5'}, 'PORT'],
        [{MONGO_URI: ''}, 'MONGO_URI'], [{MONGO_URI: 'file:///tmp/db'}, 'MONGO_URI'],
        [{NODE_ENV: 'production'}, 'CLIENT_ORIGIN'],
        [{CLIENT_ORIGIN: 'http://app.example.org'}, 'CLIENT_ORIGIN'],
        [{CLIENT_ORIGIN: origin + '/profile'}, 'CLIENT_ORIGIN']
    ])('rejects invalid settings %j', (settings, field) => {
        expect(() => readConfig({...env, ...settings})).toThrow(field);
    });

    const [checkRequest, cors] = browserPolicy(origin);
    const headers = {Origin: origin, 'Content-Length': '5', 'X-Requested-With': 'XMLHttpRequest'};
    const write = (values, json = true) => ({
        method: 'PATCH', get: field => values[field], is: type => json && type === 'application/json'
    });

    test('accepts a JSON UI request and disables response caching', () => {
        const res = {set: jest.fn()};
        const next = jest.fn();
        checkRequest(write(headers), res, next);
        expect(next).toHaveBeenCalledTimes(1);
        expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    });

    test.each([
        ['missing origin', {Origin: undefined}, true, 403],
        ['different origin', {Origin: 'http://localhost:5175'}, true, 403],
        ['missing X-Requested-With', {'X-Requested-With': undefined}, true, 403],
        ['non-JSON body', {}, false, 415]
    ])('rejects a write with %s', (_reason, changes, json, status) => {
        const req = write({...headers, ...changes}, json);
        expect(() => checkRequest(req, {set: jest.fn()}, jest.fn())).toThrow(statusError(status));
    });

    test('preflight permits the UI, its cookies and the required request headers', () => {
        const fields = new Map();
        const res = {
            getHeader: name => fields.get(name),
            setHeader: (name, value) => fields.set(name, value),
            end: jest.fn()
        };
        cors({method: 'OPTIONS', headers: {origin}}, res, jest.fn());
        expect(res.statusCode).toBe(204);
        expect(fields.get('Access-Control-Allow-Origin')).toBe(origin);
        expect(fields.get('Access-Control-Allow-Credentials')).toBe('true');
        expect(fields.get('Access-Control-Allow-Headers').split(/,\s*/))
            .toEqual(expect.arrayContaining(['Content-Type', 'X-Requested-With']));
    });
});

describe('Request validation', () => {
    const signup = {login: 'qa_user', firstName: 'Ada', lastName: 'Demo', password: 'x'.repeat(15)};
    function checked(schema, input, target = 'body') {
        const req = {[target]: input};
        const next = jest.fn();
        validate(schema, target)(req, {}, next);
        expect(next).toHaveBeenCalledTimes(1);
        return req[target];
    }

    test('normalizes names and login but keeps password whitespace', () => {
        const password = ' ' + 'p'.repeat(14);
        expect(checked('register', {...signup, login: ' abc ', firstName: ' Ada ', password}))
            .toEqual({...signup, login: 'abc', password});
    });

    test('accepts inclusive length limits with Unicode names and a 72-byte password', () => {
        const data = {...signup, login: 'a'.repeat(48), firstName: '𐐀'.repeat(80), password: 'я'.repeat(36)};
        expect(checked('register', data)).toEqual(data);
    });

    test.each([
        ['register', {...signup, login: 'xy'}],
        ['register', {...signup, login: 'a'.repeat(49)}],
        ['register', {...signup, login: '.abc'}],
        ['register', {...signup, password: '𐐀'.repeat(14)}],
        ['register', {...signup, password: 'я'.repeat(36) + 'x'}],
        ['register', {...signup, roles: [ADMIN]}],
        ['updateUser', {}],
        ['updateUser', {lastName: '  '}],
        ['updateUser', {firstName: 'a'.repeat(81)}],
        ['updateUser', {roles: [MODERATOR]}],
        ['password', {newPassword: signup.password}],
        ['password', {oldPassword: 'old', newPassword: 'short'}],
        ['addComment', {message: '  '}]
    ])('rejects invalid %s data (case %#)', (schema, input) => {
        expect(() => checked(schema, input)).toThrow(statusError(400));
    });

    test.each([USER, MODERATOR, ADMIN])('normalizes the allowed role %s', role => {
        expect(checked('changeRoles', {user: 'demo', role: role.toLowerCase()}, 'params').role).toBe(role);
    });

    test('rejects unknown roles', () => {
        expect(() => checked('changeRoles', {user: 'demo', role: 'unknown'}, 'params')).toThrow(statusError(400));
    });

    test('query validation leaves the Express query object intact', () => {
        const query = {values: ['demo,example', 'third']};
        expect(checked('tags', query, 'query')).toBe(query);
        expect(() => checked('tags', {values: 'first,,third'}, 'query')).toThrow(statusError(400));
        expect(() => checked('dateFormat', {dateFrom: '2026-02-01', dateTo: '2026-01-01'}, 'query'))
            .toThrow(statusError(400));
    });
});

describe('Session contract', () => {
    test.each([[true, '__Host-account_session'], [false, 'account_session']])(
        'sets and clears the same host-only cookie, secure = %s', (secure, name) => {
            const cookies = sessionCookies(secure);
            const res = {cookie: jest.fn(), clearCookie: jest.fn()};
            const token = 'b'.repeat(64);
            const policy = {secure, httpOnly: true, sameSite: 'strict', path: '/'};
            cookies.set(res, token);
            cookies.clear(res);
            expect(res.cookie).toHaveBeenCalledWith(name, token, {...policy, maxAge: eightHours});
            expect(res.clearCookie).toHaveBeenCalledWith(name, policy);
            expect(cookies.read({get: () => name + '=incomplete'})).toBeNull();
            expect(cookies.read({get: () => undefined})).toBeNull();
        }
    );

    test('a session is active before its deadline and rejected at the eight-hour boundary', async () => {
        const start = Date.UTC(2026, 0, 1);
        jest.useFakeTimers({now: start});
        const cookies = sessionCookies(false);
        const {token, fields} = createSession();
        expect(fields.sessionExpiresAt.getTime()).toBe(start + eightHours);
        const req = {
            app: {locals: {cookies}},
            get: () => 'theme=light; account_session=' + token
        };
        expect(cookies.read(req) === fields.sessionHash).toBe(true);
        const res = {clearCookie: jest.fn()};
        const next = jest.fn();
        // Model the time comparison used by MongoDB without opening a connection.
        const account = {_id: 'demo', roles: [USER]};
        jest.spyOn(UserAccount, 'findOne').mockImplementation(filter =>
            filter.sessionHash === fields.sessionHash && fields.sessionExpiresAt > filter.sessionExpiresAt.$gt
                ? account : null);
        jest.setSystemTime(start + eightHours - 1);
        const active = {...req};
        await requireAuth(active, res, next);
        expect(active.principal).toMatchObject({username: 'demo', roles: [USER]});
        jest.setSystemTime(start + eightHours);
        await expect(requireAuth({...req}, res, next)).rejects.toMatchObject({status: 401});
        expect(res.clearCookie).toHaveBeenCalledTimes(1);
        expect(next).toHaveBeenCalledTimes(1);
    });
});

describe('Role and ownership checks', () => {
    const req = roles => ({params: {id: 'demo-post', user: 'demo'}, principal: {username: 'demo', roles}});

    test('only the administrator passes the role filter', async () => {
        const next = jest.fn();
        const filter = auth.hasRole(ADMIN);
        await expect(filter(req([USER, MODERATOR]), {}, next)).rejects.toMatchObject({status: 403});
        await filter(req([USER, ADMIN]), {}, next);
        expect(next).toHaveBeenCalledTimes(1);
    });

    test('moderators can remove posts but only the author can edit a post', async () => {
        jest.spyOn(postService, 'getPostById').mockResolvedValue({author: 'writer'});
        const next = jest.fn();
        const moderator = req([USER, MODERATOR]);
        const remove = auth.isPostAuthorOrHasRole('id', MODERATOR);
        await remove(moderator, {}, next);
        await expect(auth.isPostAuthor('id')(moderator, {}, next)).rejects.toMatchObject({status: 403});
        await expect(remove(req([USER]), {}, next)).rejects.toMatchObject({status: 403});
        expect(next).toHaveBeenCalledTimes(1);
    });

    test('the author can edit and remove a post without a moderator role', async () => {
        jest.spyOn(postService, 'getPostById').mockResolvedValue({author: 'demo'});
        const next = jest.fn();
        await auth.isPostAuthor('id')(req([USER]), {}, next);
        await auth.isPostAuthorOrHasRole('id', MODERATOR)(req([USER]), {}, next);
        expect(next).toHaveBeenCalledTimes(2);
    });
});

describe('Public error responses', () => {
    test.each([
        [{type: 'entity.too.large'}, 413],
        [{status: 415}, 415],
        [{name: 'ValidationError'}, 400],
        [{name: 'MongoNetworkError'}, 503],
        [{name: 'MongoServerSelectionError'}, 503],
        [{status: 418}, 500]
    ])('does not expose internal detail for %j', (properties, status) => {
        const logger = jest.spyOn(console, 'error').mockImplementation(() => {});
        const res = {status: jest.fn().mockReturnThis(), json: jest.fn()};
        const privateText = 'private fixture details';
        const error = Object.assign(new Error(privateText), properties);
        handleError(error, {method: 'POST'}, res, jest.fn());
        expect(res.status).toHaveBeenCalledWith(status);
        expect(res.json).toHaveBeenCalledWith({code: status, message: expect.any(String)});
        expect(res.json.mock.calls[0][0].message).not.toContain(privateText);
        if (status >= 500) expect(logger).toHaveBeenCalledWith('Request failed', 'POST', status);
        else expect(logger).not.toHaveBeenCalled();
    });

    test('deliberate public messages are returned verbatim', () => {
        const res = {status: jest.fn().mockReturnThis(), json: jest.fn()};
        handleError(new HttpError(409, 'Already taken.'), {}, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({code: 409, message: 'Already taken.'});
    });
});

describe('Request budget', () => {
    function begin(limit, ip = '127.0.0.1') {
        const res = new EventEmitter();
        res.set = jest.fn();
        const next = jest.fn();
        limit({ip}, res, next);
        expect(next).toHaveBeenCalledTimes(1);
        return status => {
            res.statusCode = status;
            res.emit('finish');
        };
    }

    test('the default budget admits 25 failed attempts per IP per 15-minute window', () => {
        jest.useFakeTimers({now: 0});
        const limit = authLimit();
        for (let i = 0; i < 25; i++) begin(limit)(400);
        const res = {set: jest.fn()};
        const next = jest.fn();
        jest.setSystemTime(899001);
        expect(() => limit({ip: '127.0.0.1'}, res, next)).toThrow(statusError(429));
        expect(res.set).toHaveBeenCalledWith('Retry-After', '1');
        expect(next).not.toHaveBeenCalled();
        begin(limit, '127.0.0.2')(200);
        jest.setSystemTime(900000);
        begin(limit)(200);
    });

    test('pending requests count, successes and server failures release the slot', () => {
        const limit = authLimit({limit: 1});
        const finish = begin(limit);
        expect(() => begin(limit)).toThrow(statusError(429));
        finish(201);
        begin(limit)(503);
        begin(limit)(204);
        begin(limit)(401);
        expect(() => begin(limit)).toThrow(statusError(429));
    });

    test('expired keys free space and late responses cannot reset the new window', () => {
        jest.useFakeTimers({now: 0});
        const limit = authLimit({windowMs: 1000, limit: 1, maxKeys: 1});
        const finish = begin(limit);
        expect(() => begin(limit, '127.0.0.2')).toThrow(statusError(429));
        jest.setSystemTime(1000);
        begin(limit)(400);
        finish(200);
        expect(() => begin(limit)).toThrow(statusError(429));
        jest.setSystemTime(2000);
        begin(limit, '127.0.0.2')(200);
    });
});
