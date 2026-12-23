import express from 'express';
import mongoose from 'mongoose';
import {fileURLToPath} from 'node:url';
import {browserPolicy} from '../config/corsOptions.js';
import {HttpError, unavailable} from '../errors.js';
import errorHandler from '../middlewares/error.middleware.js';
import {demoDatabase} from './config.js';
import {demoAccounts} from './accounts.js';

export const assets = fileURLToPath(new URL('../../../frontend/dist-demo/', import.meta.url));

function collection() {
    if (mongoose.connection.name !== demoDatabase) throw new Error('Wrong database for demo');
    return mongoose.connection.db.collection('demo_accounts');
}

export async function prepareDemoDatabase() {
    const accounts = collection();
    // Never start with a missing or incompatible TTL index. Never drop existing indexes.
    await accounts.createIndex({expiresAt: 1}, {name: 'demo_expiry', expireAfterSeconds: 0});
    const index = (await accounts.indexes()).find(i => i.name === 'demo_expiry');
    if (index?.expireAfterSeconds !== 0 || index.key.expiresAt !== 1 || index.partialFilterExpression) {
        throw new Error('Missing demo cleanup');
    }
}

// Separate entry point. No regular accounts, forum, admin bootstrap or general file server.
export function createDemoApp({clientOrigin, production}) {
    const app = express();
    app.disable('x-powered-by');
    if (production) app.set('trust proxy', 1);
    app.use((req, res, next) => {
        res.set({
            'Cache-Control': 'no-store',
            'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
            // With no-referrer, Safari sends Origin: null on same-origin POST and PATCH.
            'Referrer-Policy': 'same-origin',
            'X-Content-Type-Options': 'nosniff',
            'X-Robots-Tag': 'noindex, nofollow'
        });
        if (production) res.set('Strict-Transport-Security', 'max-age=31536000');
        next();
    });
    app.use('/assets', express.static(assets + 'assets', {index: false, redirect: false}));
    app.get(['/', '/profile'], (req, res) => res.sendFile(assets + 'index.html'));
    app.use(browserPolicy(clientOrigin));
    app.use((req, res, next) => {
        if (mongoose.connection.readyState !== 1) throw unavailable();
        next();
    });
    app.get('/health/ready', (req, res) => res.json({ready: true}));
    app.use('/account', express.json({limit: '8kb', inflate: false}), demoAccounts(collection(), production));
    app.use(() => { throw new HttpError(404, 'Route not found.'); });
    app.use(errorHandler);
    return app;
}
