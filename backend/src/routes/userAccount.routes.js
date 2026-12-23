import {Router} from 'express';
import {ADMIN} from '../config/constants.js';
import account from '../controllers/userAccount.controller.js';
import validate from '../middlewares/validation.middleware.js';
import requireAuth from '../middlewares/authentication.middleware.js';
import auth from '../middlewares/authorization.middleware.js';
import {authLimit} from '../middlewares/limit.middleware.js';

const router = Router();
const ownOrAdmin = auth.isOwnerOrHasRole('user', ADMIN);
const admin = auth.hasRole(ADMIN);
const limit = authLimit();

router.post('/register', limit, validate('register'), account.register);
router.post('/login', limit, validate('login'), account.login);
router.post('/logout', account.logout);
router.get('/me', requireAuth, account.me);
router.patch('/password', requireAuth, limit, validate('password'), account.changePassword);
router.get('/user/:user', requireAuth, ownOrAdmin, account.getUser);
router.delete('/user/:user', requireAuth, ownOrAdmin, account.deleteUser);
router.patch('/user/:user', requireAuth, auth.isOwner('user'), validate('updateUser'), account.updateUser);
router.patch('/user/:user/role/:role', requireAuth, admin, validate('changeRoles', 'params'), account.addRole);
router.delete('/user/:user/role/:role', requireAuth, admin, validate('changeRoles', 'params'), account.deleteRole);

export default router;
