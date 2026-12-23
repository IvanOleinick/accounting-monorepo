import users from '../repositories/userAccount.repository.js';
import {signInRequired} from '../errors.js';

export default async function requireAuth(req, res, next) {
    const digest = req.app.locals.cookies.read(req);
    const user = digest && await users.bySession(digest);
    if (!user) {
        req.app.locals.cookies.clear(res);
        throw signInRequired();
    }
    req.principal = {username: user._id, roles: user.roles, digest};
    req.account = user;
    next();
}
