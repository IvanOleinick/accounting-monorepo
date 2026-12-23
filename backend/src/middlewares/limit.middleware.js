import {HttpError} from '../errors.js';

// Bound the number of in-flight and failed attempts on a single API instance.
// For multiple instances use a common rate limiter at the gateway.
export function authLimit({windowMs = 15 * 60 * 1000, limit = 25, maxKeys = 10000,
    countAll = false, keyOf = req => req.ip} = {}) {
    const attempts = new Map();
    return (req, res, next) => {
        const now = Date.now();
        // Fixed windows, oldest entries first.
        for (const [key, item] of attempts) {
            if (item.until > now) break;
            attempts.delete(key);
        }
        const key = keyOf(req);
        let item = attempts.get(key);
        if (!item && attempts.size < maxKeys) {
            item = {count: 0, until: now + windowMs};
            attempts.set(key, item);
        }
        if (!item || item.count >= limit) {
            res.set('Retry-After', String(Math.ceil(((item?.until || now + windowMs) - now) / 1000)));
            throw new HttpError(429, 'Too many attempts. Please try again later.');
        }
        item.count++;
        if (countAll) return next();
        res.once('finish', () => {
            if (res.statusCode < 400 || res.statusCode >= 500) item.count--;
            if (!item.count && attempts.get(key) === item) attempts.delete(key);
        });
        next();
    };
}
