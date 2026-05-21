import 'dotenv/config';
import Fastify from 'fastify';
import fastifyMultipart from '@fastify/multipart';
import fastifyOauth2 from '@fastify/oauth2';

import prismaPlugin from '../backend/src/plugins/prisma.js';
import authPlugin from '../backend/src/plugins/auth.js';
import corsPlugin from '../backend/src/plugins/cors.js';
import r2Plugin from '../backend/src/plugins/r2.js';
import securityPlugin from '../backend/src/plugins/security.js';

import authRoutes from '../backend/src/routes/auth.js';
import booksRoutes from '../backend/src/routes/books.js';
import subscriptionsRoutes from '../backend/src/routes/subscriptions.js';
import creatorRoutes from '../backend/src/routes/creator.js';
import paymentsRoutes from '../backend/src/routes/payments.js';
import todosRoutes from '../backend/src/routes/todos.js';

// Built once per cold start, reused across warm invocations
const fastify = Fastify({ logger: process.env.NODE_ENV !== 'production' });

await fastify.register(corsPlugin);
await fastify.register(securityPlugin);
await fastify.register(authPlugin);
await fastify.register(prismaPlugin);
await fastify.register(r2Plugin);
await fastify.register(fastifyMultipart, {
    limits: { fileSize: 100 * 1024 * 1024 },
});

await fastify.register(fastifyOauth2, {
    name: 'googleOAuth2',
    scope: ['profile', 'email'],
    credentials: {
        client: {
            id: process.env.GOOGLE_CLIENT_ID,
            secret: process.env.GOOGLE_CLIENT_SECRET,
        },
        auth: fastifyOauth2.GOOGLE_CONFIGURATION,
    },
    startRedirectPath: '/auth/google',
    callbackUri: process.env.GOOGLE_CALLBACK_URL,
});

await fastify.register(authRoutes);
await fastify.register(booksRoutes);
await fastify.register(subscriptionsRoutes);
await fastify.register(creatorRoutes);
await fastify.register(paymentsRoutes);
await fastify.register(todosRoutes);

fastify.get('/health', () => ({ status: 'ok', ts: new Date().toISOString() }));

await fastify.ready();

export default (req, res) => {
    fastify.server.emit('request', req, res);
};
