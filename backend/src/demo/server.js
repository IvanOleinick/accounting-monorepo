import {access} from 'node:fs/promises';
import {once} from 'node:events';
import mongoose from 'mongoose';
import {assets, createDemoApp, prepareDemoDatabase} from './app.js';
import {readDemoConfig, demoDatabase} from './config.js';

try {
    const config = readDemoConfig();
    await access(assets + 'index.html');
    await mongoose.connect(config.uri, {
        dbName: demoDatabase, maxPoolSize: 5, serverSelectionTimeoutMS: 10000,
        ...(config.production ? {tls: true, authSource: 'admin'} : {directConnection: true})
    });
    await prepareDemoDatabase();
    const server = createDemoApp(config).listen(config.port, config.host);
    await once(server, 'listening');
    console.log('Account demo ready at ' + config.clientOrigin);
    const stop = () => server.close(() => mongoose.disconnect());
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
} catch {
    // Connection errors can include credentials. Never log the URI.
    console.error('Demo startup failed. Check the demo build, port, origin, DEMO_MONGO_URI and TTL index permissions.');
    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
}
