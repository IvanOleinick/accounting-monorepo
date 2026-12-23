import postService from '../services/post.service.js';
import {denied} from '../errors.js';

const authorize = predicate => async (req, res, next) => {
    if (!await predicate(req)) throw denied();
    next();
};
const hasRole = (req, role) => Boolean(role && req.principal.roles.includes(role));
const owner = (param, role) => authorize(req =>
    req.params[param] === req.principal.username || hasRole(req, role));
const author = (param, role) => authorize(async req => {
    const post = await postService.getPostById(req.params[param]);
    return post.author === req.principal.username || hasRole(req, role);
});

export default {
    hasRole: role => authorize(req => hasRole(req, role)),
    isOwner: owner, isOwnerOrHasRole: owner,
    isPostAuthor: author, isPostAuthorOrHasRole: author
};
