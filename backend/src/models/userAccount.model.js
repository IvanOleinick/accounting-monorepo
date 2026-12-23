import {model, Schema} from 'mongoose';
import {USER, ADMIN, MODERATOR} from '../config/constants.js';

const userAccountSchema = new Schema({
    _id: {type: String, required: true, alias: 'login'},
    password: {type: String, required: true, select: false},
    firstName: {type: String, required: true},
    lastName: {type: String, required: true},
    roles: {type: [String], enum: [USER, MODERATOR, ADMIN], default: [USER]},
    // Expiry concerns the session only. A TTL index here would delete the entire user.
    adminProvisioned: {type: Boolean, default: false},
    sessionHash: {type: String, select: false, index: true, sparse: true},
    sessionExpiresAt: {type: Date, select: false}
}, {
    versionKey: false,
    toJSON: {
        transform: (_doc, {_id, firstName, lastName, roles}) => ({login: _id, firstName, lastName, roles})
    }
});

export default model('UserAccount', userAccountSchema, 'users');
