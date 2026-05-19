import 'dotenv/config';
import Fastify from 'fastify';
import fastifyMultipart from '@fastify/multipart';

import prismaPlugin from './plugins/prisma.js';
import authPlugin from './plugins/auth.js';
import corsPlugin from './plugins/cors.js';
import r2Plugin from './plugins/r2.js';

import authRoutes from './routes/auth.js';
import booksRoutes from './routes/books.js';
import subscriptionsRoutes from './routes/subscriptions.js';
import creatorRoutes from './routes/creator.js';
import paymentsRoutes from './routes/payments.js';
import todosRoutes from './routes/todos.js';

const fastify = Fastify({
    logger: {
        level: process.env.NODE_ENV === 'production' ? 'warn' : 'info',
        transport: process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { colorize: true } }
            : undefined,
    },
});

// ── Plugins ──────────────────────────────────────────────────────────────────
await fastify.register(corsPlugin);
await fastify.register(authPlugin);
await fastify.register(prismaPlugin);
await fastify.register(r2Plugin);
await fastify.register(fastifyMultipart, {
    limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB max PDF upload
});

// ── Routes ───────────────────────────────────────────────────────────────────
await fastify.register(authRoutes);
await fastify.register(booksRoutes);
await fastify.register(subscriptionsRoutes);
await fastify.register(creatorRoutes);
await fastify.register(paymentsRoutes);
await fastify.register(todosRoutes);

// ── Health check ─────────────────────────────────────────────────────────────
fastify.get('/health', () => ({ status: 'ok', ts: new Date().toISOString() }));

// ── Start ────────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3000', 10);

try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`\n  🧠 Cranium API running on http://localhost:${PORT}\n`);
} catch (err) {
    fastify.log.error(err);
    process.exit(1);
}
