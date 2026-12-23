import {HttpError, unavailable} from '../errors.js';

const databaseErrors = new Set([
    'MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError',
    'MongooseServerSelectionError', 'MongoNotConnectedError', 'MongoTopologyClosedError'
]);

function publicError(error) {
    if (error instanceof HttpError) return error;
    if (error.type === 'entity.too.large') return new HttpError(413, 'Request is too large.');
    if (error.status === 415) return new HttpError(415, 'Unsupported content type.');
    if (error.status === 400 || error.name === 'ValidationError' || error.name === 'CastError') {
        return new HttpError(400, 'Invalid request.');
    }
    if (databaseErrors.has(error.name)) return unavailable();
    return new HttpError(500, 'Unable to complete the request. Please try again.');
}

export default function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
    const {status, message} = publicError(error);
    if (status >= 500) console.error('Request failed', req.method, status);
    res.status(status).json({code: status, message});
}
