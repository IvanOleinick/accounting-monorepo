import express from 'express';
import mongoose from 'mongoose';
import {browserPolicy} from './config/corsOptions.js';
import {sessionCookies} from './session.js';
import {HttpError, unavailable} from './errors.js';
import requireAuth from './middlewares/authentication.middleware.js';
import errorHandler from './middlewares/error.middleware.js';
import accounts from './routes/userAccount.routes.js';
import forum from './routes/post.routes.js';

export function createApp({clientOrigin, production = false, secureCookies = production,
    isReady = () => mongoose.connection.readyState === 1}) {
    const app = express();
    app.disable('x-powered-by');
    app.locals.cookies = sessionCookies(secureCookies);
    app.use(browserPolicy(clientOrigin));
    app.use((req, res, next) => {
        if (!isReady()) throw unavailable();
        next();
    });
    app.get('/health/ready', (req, res) => res.json({ready: true}));
    app.use(express.json({limit: '64kb', inflate: false}));
    app.use('/account', accounts);
    app.use('/forum', requireAuth, forum);
    app.use(() => { throw new HttpError(404, 'Route not found.'); });
    app.use(errorHandler);
    return app;
}
