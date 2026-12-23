// Only deliberately public messages may cross the HTTP boundary.
export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export const signInRequired = () => new HttpError(401, 'Please sign in again.');
export const denied = () => new HttpError(403, 'Access denied.');
export const unavailable = () => new HttpError(503, 'Service temporarily unavailable. Please try again.');
