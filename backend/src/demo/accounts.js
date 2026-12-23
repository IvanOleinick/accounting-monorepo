import {randomUUID} from 'node:crypto';
import {Router} from 'express';
import bcrypt from 'bcrypt';
import {USER} from '../config/constants.js';
import {denied, HttpError, signInRequired} from '../errors.js';
import {issueToken, sessionCookies} from '../session.js';
import validate from '../middlewares/validation.middleware.js';
import {authLimit} from '../middlewares/limit.middleware.js';
import {lifetimeMs} from './config.js';

// Never return the browser key, session digest, password hash or internal document.
const profile = ({login, firstName, lastName}) => ({login, firstName, lastName, roles: [USER]});
const active = id => ({_id: id, expiresAt: {$gt: new Date()}});
const metadata = (res, doc) => res.set({
    'X-Demo-Expires-At': doc.expiresAt.toISOString(),
    'X-Demo-Id': doc.demoId
});
const cost = 12;

// Limit even successful registrations and cap work across all IPs on the free instance.
function passwordBudget() {
    const options = {windowMs: 60_000, countAll: true};
    let running = 0;
    return [
        authLimit({...options, limit: 12}),
        authLimit({...options, limit: 40, keyOf: () => 'all'}),
        action => async (req, res) => {
            if (running >= 3) {
                res.set('Retry-After', '5');
                throw new HttpError(429, 'Demo busy. Try again in a few seconds.');
            }
            running++;
            try { await action(req, res); } finally { running--; }
        }
    ];
}

export function demoAccounts(accounts, secure) {
    const router = Router();
    const browser = sessionCookies(secure, 'demo_browser');
    const session = sessionCookies(secure, 'demo_session');
    const [ipBudget, globalBudget, bounded] = passwordBudget();
    const budget = [ipBudget, globalBudget];

    function start(res, account, token) {
        if (!account) throw signInRequired();
        const remaining = account.expiresAt.getTime() - Date.now();
        if (remaining <= 0) throw signInRequired();
        session.set(res, token, remaining);
        metadata(res, account);
    }

    router.use(authLimit({windowMs: 60_000, countAll: true, limit: 120}));
    router.use(async (req, res, next) => {
        // The login is deliberately not a primary key. Two visitors may use the same sample.
        const id = browser.read(req);
        req.sandbox = id ? await accounts.findOne(active(id)) : null;
        if (req.sandbox) metadata(res, req.sandbox);
        next();
    });

    // Cookies are shared between tabs. A stale tab must never change a newly created profile.
    // The public demo ID only guards against stale writes. Cookies still authenticate requests.
    function sameDemo(req, res, next) {
        const shown = req.get('X-Demo-Id');
        if (req.sandbox && shown !== req.sandbox.demoId) {
            throw new HttpError(409, 'This demo changed in another tab. Refresh and try again.');
        }
        if (!req.sandbox && shown) throw signInRequired();
        next();
    }

    function signedIn(req, res, next) {
        const digest = session.read(req);
        if (!digest || digest !== req.sandbox?.sessionHash) throw signInRequired();
        req.sessionDigest = digest;
        next();
    }

    router.post('/register', budget, validate('register'), bounded(async (req, res) => {
        if (req.sandbox) throw new HttpError(409, 'Sign in or reset this demo before starting another.');
        const {login, firstName, lastName, password} = req.body;
        if (login.toLowerCase() === 'admin') throw new HttpError(409, 'This login is reserved.');
        const key = issueToken();
        const auth = issueToken();
        const account = {
            _id: key.digest, demoId: randomUUID(), login, firstName, lastName,
            password: await bcrypt.hash(password, cost),
            sessionHash: auth.digest, expiresAt: new Date(Date.now() + lifetimeMs)
        };
        await accounts.insertOne(account);
        browser.set(res, key.token, lifetimeMs);
        start(res, account, auth.token);
        res.status(201).json(profile(account));
    }));

    router.post('/login', sameDemo, budget, validate('login'), bounded(async (req, res) => {
        const account = req.sandbox;
        if (!account || account.login !== req.body.login ||
            !await bcrypt.compare(req.body.password, account.password)) {
            throw new HttpError(401, 'Incorrect login or password for this browser’s demo.');
        }
        const auth = issueToken();
        const current = await accounts.findOneAndUpdate(
            {...active(account._id), password: account.password},
            {$set: {sessionHash: auth.digest}}, {returnDocument: 'after'});
        start(res, current, auth.token);
        res.json(profile(current));
    }));

    router.get('/me', signedIn, (req, res) => res.json(profile(req.sandbox)));

    router.patch('/user/:user', sameDemo, signedIn, validate('updateUser'), async (req, res) => {
        if (req.params.user !== req.sandbox.login) throw denied();
        const changes = {};
        for (const field of ['firstName', 'lastName']) {
            if (req.body[field] !== undefined) changes[field] = req.body[field];
        }
        const saved = await accounts.findOneAndUpdate(
            {...active(req.sandbox._id), sessionHash: req.sessionDigest},
            {$set: changes}, {returnDocument: 'after'});
        if (!saved) throw signInRequired();
        res.json(profile(saved));
    });

    router.patch('/password', sameDemo, signedIn, budget, validate('password'), bounded(async (req, res) => {
        const {oldPassword, newPassword} = req.body;
        const account = req.sandbox;
        if (!await bcrypt.compare(oldPassword, account.password)) {
            throw new HttpError(400, 'Current password is incorrect.');
        }
        if (oldPassword === newPassword) throw new HttpError(400, 'Choose a different new password.');
        const auth = issueToken();
        const password = await bcrypt.hash(newPassword, cost);
        const saved = await accounts.findOneAndUpdate(
            {...active(account._id), sessionHash: req.sessionDigest},
            {$set: {password, sessionHash: auth.digest}}, {returnDocument: 'after'});
        start(res, saved, auth.token);
        res.status(204).end();
    }));

    router.post('/logout', sameDemo, async (req, res) => {
        const digest = session.read(req);
        if (req.sandbox && digest) {
            await accounts.updateOne({...active(req.sandbox._id), sessionHash: digest},
                {$unset: {sessionHash: 1}});
        }
        session.clear(res);
        res.status(204).end();
    });

    // The browser cookie survives logout so the visitor can erase their own record.
    router.post('/reset', sameDemo, async (req, res) => {
        if (req.sandbox) await accounts.deleteOne({_id: req.sandbox._id});
        res.removeHeader('X-Demo-Expires-At');
        res.removeHeader('X-Demo-Id');
        browser.clear(res);
        session.clear(res);
        res.status(204).end();
    });
    return router;
}
