import cors from 'cors';
import {denied, HttpError} from '../errors.js';

export function browserPolicy(origin) {
    return [
        (req, res, next) => {
            res.set('Cache-Control', 'no-store');
            res.set('X-Content-Type-Options', 'nosniff');
            res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
            const source = req.get('Origin');
            if (source !== undefined && source !== origin) throw denied();
            if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
                if (source !== origin || req.get('X-Requested-With') !== 'XMLHttpRequest') throw denied();
                if ((Number(req.get('Content-Length')) || req.get('Transfer-Encoding')) &&
                    !req.is('application/json')) throw new HttpError(415, 'Use application/json.');
            }
            next();
        },
        cors({
            origin, credentials: true,
            methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'X-Requested-With']
        })
    ];
}
