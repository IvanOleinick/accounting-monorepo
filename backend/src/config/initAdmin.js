// Explicit local maintenance command only. Never invoked on server startup.
// Supply a new password through a pipe, never as a command-line argument.
import {pathToFileURL} from 'node:url';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
import User from '../models/userAccount.model.js';
import {USER, MODERATOR, ADMIN} from './constants.js';
import {readConfig} from './config.js';

async function provision() {
    if (process.stdin.isTTY || process.argv[2] !== '--set-admin') {
        throw new Error('Provide a password on stdin and pass --set-admin.');
    }
    process.stdin.setEncoding('utf8');
    let input = '';
    for await (const chunk of process.stdin) {
        input += chunk;
        if (input.length > 128) throw new Error('Too long.');
    }
    const value = input.replace(/\r?\n$/, '');
    if (Array.from(value).length < 15 || Buffer.byteLength(value) > 72 || /[\r\n]/.test(value)) {
        throw new Error('Invalid password length.');
    }
    dotenv.config({quiet: true});
    const config = readConfig();
    const password = await bcrypt.hash(value, 12);
    await mongoose.connect(config.uri, {dbName: config.dbName, serverSelectionTimeoutMS: 5000});
    await User.updateOne({_id: 'admin'}, {
        $set: {password, adminProvisioned: true, roles: [USER, MODERATOR, ADMIN]},
        $setOnInsert: {firstName: 'Administrator', lastName: 'Administrator'},
        $unset: {sessionHash: 1, sessionExpiresAt: 1}
    }, {upsert: true, runValidators: true});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        await provision();
        console.log('Administrator provisioned.');
    } catch {
        console.error('Admin setup failed. Check configuration, --set-admin and the password on stdin.');
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}
