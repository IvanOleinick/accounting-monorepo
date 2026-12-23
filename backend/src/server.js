import dotenv from 'dotenv';
import mongoose from 'mongoose';
import {once} from 'node:events';
import {createApp} from './app.js';
import {readConfig} from './config/config.js';

dotenv.config({quiet: true});
mongoose.set('bufferCommands', false);

async function startServer() {
    let config;
    try {
        config = readConfig();
    } catch {
        console.error('Invalid configuration. Check MONGO_URI, CLIENT_ORIGIN and PORT.');
        process.exitCode = 1;
        return;
    }
    try {
        await mongoose.connect(config.uri, {
            ...(config.dbName ? {dbName: config.dbName} : {}),
            serverSelectionTimeoutMS: 5000
        });
        await mongoose.connection.db.command({ping: 1});
        console.log('MongoDB connected successfully');
        const server = createApp(config).listen(config.port, config.host);
        await once(server, 'listening');
        console.log('Server started on port ' + config.port);
        const stop = () => {
            server.close(async () => { await mongoose.disconnect(); });
        };
        process.once('SIGTERM', stop);
        process.once('SIGINT', stop);
    } catch {
        console.error('Server startup failed. Check MongoDB connectivity and the listening port.');
        await mongoose.disconnect().catch(() => {});
        process.exitCode = 1;
    }
}

startServer();
