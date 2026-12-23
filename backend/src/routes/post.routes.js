import {Router} from 'express';
import {MODERATOR} from '../config/constants.js';
import postController from '../controllers/post.controller.js';
import auth from '../middlewares/authorization.middleware.js';
import validate from '../middlewares/validation.middleware.js';
import {HttpError} from '../errors.js';

const router = Router();
router.param('id', (req, res, next, id) => {
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new HttpError(400, 'Invalid post ID.');
    next();
});

router.post('/post/:author', auth.isOwner('author'), validate('createPost'), postController.createPost);
router.get('/post/:id', postController.getPostById);
router.delete('/post/:id', auth.isPostAuthorOrHasRole('id', MODERATOR), postController.deletePost);
router.patch('/post/:id/like', postController.addLike);
router.get('/posts/author/:author', postController.getPostsByAuthor);
router.patch('/post/:id/comment/:commenter', auth.isOwner('commenter'), validate('addComment'), postController.addComment);
router.get('/posts/tags', validate('tags', 'query'), postController.getPostsByTags);
router.get('/posts/period', validate('dateFormat', 'query'), postController.getPostsByPeriod);
router.patch('/post/:id', auth.isPostAuthor('id'), validate('updatePost'), postController.updatePost);

export default router;
