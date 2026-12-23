import UserAccount from '../models/userAccount.model.js';

const updated = {returnDocument: 'after', runValidators: true};
const active = sessionHash => ({sessionHash, sessionExpiresAt: {$gt: new Date()}});

export default {
    create: data => UserAccount.create(data),
    byLogin: login => UserAccount.findById(login),
    forPassword: login => UserAccount.findById(login).select('+password'),
    bySession: digest => UserAccount.findOne(active(digest)),
    // Match the verified password as well, so a concurrent reset cannot log a user back in.
    startSession: (user, fields) => UserAccount.findOneAndUpdate(
        {_id: user._id, password: user.password}, {$set: fields}, updated),
    endSession: sessionHash => UserAccount.updateOne({sessionHash}, {
        $unset: {sessionHash: 1, sessionExpiresAt: 1}
    }),
    changePassword: (user, digest, fields) => UserAccount.findOneAndUpdate(
        {_id: user._id, password: user.password, ...active(digest)}, {$set: fields}, updated),
    updateProfile: (login, data) => UserAccount.findByIdAndUpdate(login, {$set: data}, updated),
    deleteUser: login => UserAccount.findByIdAndDelete(login),
    changeRole: (login, role, add) => UserAccount.findByIdAndUpdate(login, {
        [add ? '$addToSet' : '$pull']: {roles: role},
        $unset: {sessionHash: 1, sessionExpiresAt: 1}
    }, updated)
};
