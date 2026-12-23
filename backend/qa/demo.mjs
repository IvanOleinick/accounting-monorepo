// Run against a disposable, local MongoDB. VERIFY_TTL=true also waits for the MongoDB TTL monitor.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import mongoose from 'mongoose';
import request from 'supertest';
import {createDemoApp, prepareDemoDatabase} from '../src/demo/app.js';

const origin = 'http://localhost:5180';
const expiryHeader = 'x-demo-expires-at';
const lifetime = 30 * 60 * 1000;
const login = 'qa-' + randomUUID();
const credentials = {login, password: randomUUID()};
const profile = firstName => ({login, firstName, lastName: 'Demo', roles: ['USER']});
const signup = firstName => ({...credentials, firstName, lastName: 'Demo'});
const path = '/account/user/' + login;

function localDatabase(uri) {
    const match = /^mongodb:\/\/(?:localhost|127\.0\.0\.1):([1-9]\d{0,4})\/account_portfolio_demo$/.exec(uri);
    if (!match || Number(match[1]) > 65535) {
        throw new Error('Use DEMO_MONGO_URI=mongodb://127.0.0.1:<port>/account_portfolio_demo');
    }
    return 'mongodb://127.0.0.1:' + match[1] + '/account_portfolio_demo';
}

async function verify(server, accounts) {
    const indexes = await accounts.indexes();
    assert(indexes.some(index => index.key.expiresAt === 1 && index.expireAfterSeconds === 0),
        'Missing TTL index on expiresAt');
    // Supertest sets Origin explicitly, while Safari derives it from the HTML policy.
    for (const page of ['/', '/profile']) {
        await request(server).get(page).expect(200).expect('Referrer-Policy', 'same-origin');
    }
    for (const source of ['null', 'https://other.example']) {
        await request(server).post('/account/register')
            .set('Origin', source).set('X-Requested-With', 'XMLHttpRequest')
            .send(signup('Alex')).expect(403);
    }
    console.log('OK  Demo pages preserve same-origin requests and reject untrusted origins');
    const browser = () => request.agent(server)
        .set('Origin', origin).set('X-Requested-With', 'XMLHttpRequest').timeout(10000);
    const first = browser();
    const second = browser();
    const started = Date.now();
    const created = await first.post('/account/register').send(signup('Alex')).expect(201);
    assert.deepEqual(created.body, profile('Alex'));
    const firstId = created.headers['x-demo-id'];
    assert.ok(firstId);
    first.set('X-Demo-Id', firstId);
    const expires = created.headers[expiryHeader];
    assert(Date.parse(expires) >= started + lifetime && Date.parse(expires) <= Date.now() + lifetime,
        'Expected a fixed 30-minute lifetime');
    const cookies = created.headers['set-cookie'];
    assert(cookies?.length === 2 && cookies.every(c => /;\s*HttpOnly/i.test(c) && /;\s*SameSite=Strict/i.test(c)),
        'Both sandbox and session cookies must be HttpOnly and SameSite=Strict');
    const initial = await accounts.findOne({login});
    assert.equal(initial.expiresAt.toISOString(), expires);
    assert(initial.password && initial.password !== credentials.password && initial.sessionHash,
        'Expected hashed password and active session');
    await first.get('/account/me').expect(200, profile('Alex')).expect(expiryHeader, expires);
    await first.post('/account/register').send(signup('Duplicate')).expect(409);
    await first.post('/forum/post/' + login).send({title: 'Example', content: 'Example'}).expect(404);
    await first.patch(path + '/role/MODERATOR').send({}).expect(404);
    await first.post('/account/reset').set('Origin', 'https://other.example').expect(403);
    console.log('OK  Demo scope, cookies, access policy and fixed expiry');

    // Shared sample credentials must not grant access to a different browser's profile.
    await second.post('/account/login').send(credentials).expect(401);
    const other = await second.post('/account/register').send(signup('Sam')).expect(201, profile('Sam'));
    const secondId = other.headers['x-demo-id'];
    assert.ok(secondId && secondId !== firstId);
    await second.post('/account/reset').expect(409);
    await second.post('/account/reset').set('X-Demo-Id', firstId).expect(409);
    await second.patch(path).set('X-Demo-Id', firstId).send({firstName: 'Stale'}).expect(409);
    second.set('X-Demo-Id', secondId);
    assert.equal(await accounts.countDocuments({login}), 2);
    await first.patch(path).send({expiresAt: '2099-01-01'}).expect(400);
    await first.patch(path + 'other').send({firstName: 'Robin'}).expect(403);
    await first.patch(path).send({firstName: 'Robin'}).expect(200, profile('Robin'));
    await second.get('/account/me').expect(200, profile('Sam'));
    const newPassword = randomUUID();
    await first.patch('/account/password').send({oldPassword: credentials.password, newPassword}).expect(204);
    const changed = await accounts.findOne({_id: initial._id, login});
    assert(changed.sessionHash && changed.sessionHash !== initial.sessionHash, 'Session was not rotated');
    await first.get('/account/me').expect(200, profile('Robin')).expect(expiryHeader, expires);
    await first.post('/account/logout').expect(204);
    await first.get('/account/me').expect(401).expect(expiryHeader, expires);
    await first.post('/account/login').send(credentials).expect(401);
    await first.post('/account/login').send({login, password: newPassword}).expect(200, profile('Robin'));
    await first.get('/account/me').expect(200, profile('Robin')).expect(expiryHeader, expires);
    console.log('OK  Same-login isolation, profile update, password change and re-login');

    await first.post('/account/logout').expect(204);
    await first.post('/account/reset').expect(204);
    const reset = await first.get('/account/me').expect(401);
    assert.equal(reset.headers[expiryHeader], undefined);
    assert.equal(await accounts.countDocuments({_id: initial._id, login}), 0);
    await second.get('/account/me').expect(200, profile('Sam'));
    console.log('OK  Signed-out reset deletes only its own sandbox');

    // Move only this run's remaining document past expiry, leaving its session cookies intact.
    const remaining = await accounts.findOne({login, firstName: 'Sam'});
    const filter = {_id: remaining._id, login};
    const result = await accounts.updateOne(filter, {$set: {expiresAt: new Date(Date.now() - 1000)}});
    assert.equal(result.modifiedCount, 1);
    await second.get('/account/me').expect(401);
    console.log('OK  Expired sandbox denied immediately');
    if (process.env.VERIFY_TTL === 'true') {
        const deadline = Date.now() + 85000;
        while (await accounts.countDocuments(filter)) {
            assert(Date.now() < deadline, 'MongoDB did not delete the expired document within 85 seconds');
            await wait(1000);
        }
        console.log('OK  MongoDB deleted the expired document');
    }
}

const uri = localDatabase(process.env.DEMO_MONGO_URI);
await mongoose.connect(uri, {directConnection: true, serverSelectionTimeoutMS: 5000});
try {
    await prepareDemoDatabase();
    const accounts = mongoose.connection.db.collection('demo_accounts');
    const app = createDemoApp({clientOrigin: origin, production: false});
    const server = app.listen(0, '127.0.0.1');
    try {
        await once(server, 'listening');
        await verify(server, accounts);
    } finally {
        server.close();
        await accounts.deleteMany({login});
    }
} finally {
    await mongoose.disconnect();
}
