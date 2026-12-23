import service from '../services/userAccount.service.js';

const start = (action, status) => async (req, res) => {
    const {user, token} = await action(req.body);
    req.app.locals.cookies.set(res, token);
    res.status(status).json(user);
};
const role = add => async (req, res) => {
    const user = await service.changeRole(req.principal, req.params, add);
    res.json({login: user._id, roles: user.roles});
};

export default {
    register: start(service.register, 201),
    login: start(service.login, 200),
    me(req, res) {
        res.json(req.account);
    },
    async logout(req, res) {
        const {cookies} = req.app.locals;
        await service.logout(cookies.read(req));
        cookies.clear(res);
        res.status(204).end();
    },
    async changePassword(req, res) {
        const token = await service.changePassword(req.principal, req.body);
        req.app.locals.cookies.set(res, token);
        res.status(204).end();
    },
    async getUser(req, res) {
        res.json(await service.getUser(req.params.user));
    },
    async updateUser(req, res) {
        res.json(await service.updateUser(req.params.user, req.body));
    },
    async deleteUser(req, res) {
        const user = await service.deleteUser(req.params.user);
        if (user._id === req.principal.username) req.app.locals.cookies.clear(res);
        res.json(user);
    },
    addRole: role(true),
    deleteRole: role(false)
};
