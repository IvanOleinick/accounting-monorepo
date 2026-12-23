import {randomBytes} from 'node:crypto';
import bcrypt from 'bcrypt';
import users from '../repositories/userAccount.repository.js';
import {createSession} from '../session.js';
import {HttpError, signInRequired, denied} from '../errors.js';
import {USER} from '../config/constants.js';

const cost = 12;
// Use the same password verification step for a missing login.
const dummyHash = bcrypt.hash(randomBytes(32).toString('hex'), cost);

function found(user) {
    if (!user) throw new HttpError(404, 'Account not found.');
    return user;
}

async function register({login, password, firstName, lastName}) {
    if (login.toLowerCase() === 'admin') throw new HttpError(409, 'This login is reserved.');
    const {fields, token} = createSession();
    const hashed = await bcrypt.hash(password, cost);
    try {
        const user = await users.create({
            _id: login, password: hashed, firstName, lastName, roles: [USER], ...fields
        });
        return {user, token};
    } catch (error) {
        if (error.code === 11000) throw new HttpError(409, 'This login is already taken.');
        throw error;
    }
}

async function login({login, password}) {
    const user = await users.forPassword(login);
    const matches = await bcrypt.compare(password, user?.password ?? await dummyHash);
    if (!matches || !user || (user._id === 'admin' && !user.adminProvisioned)) throw new HttpError(401, 'Incorrect login or password.');
    const {fields, token} = createSession();
    const current = await users.startSession(user, fields);
    if (!current) throw signInRequired();
    return {user: current, token};
}

async function changePassword(principal, {oldPassword, newPassword}) {
    const user = await users.forPassword(principal.username);
    if (!user) throw signInRequired();
    if (!await bcrypt.compare(oldPassword, user.password)) {
        throw new HttpError(400, 'Current password is incorrect.');
    }
    if (oldPassword === newPassword) {
        throw new HttpError(400, 'Choose a different new password.');
    }
    const {fields, token} = createSession();
    const password = await bcrypt.hash(newPassword, cost);
    if (!await users.changePassword(user, principal.digest, {...fields, password})) throw signInRequired();
    return token;
}

async function updateUser(login, {firstName, lastName}) {
    const changes = {};
    if (firstName !== undefined) changes.firstName = firstName;
    if (lastName !== undefined) changes.lastName = lastName;
    return found(await users.updateProfile(login, changes));
}

async function changeRole(principal, {user, role}, add) {
    // An administrator may not revoke their own access or remove the base role.
    if (principal.username === user || (!add && role === USER)) throw denied();
    return found(await users.changeRole(user, role, add));
}

export default {
    login, register, changePassword, updateUser, changeRole,
    getUser: async login => found(await users.byLogin(login)),
    deleteUser: async login => found(await users.deleteUser(login)),
    logout: async digest => { if (digest) await users.endSession(digest); }
};
