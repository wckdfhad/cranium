import fp from 'fastify-plugin';
import fastifyCors from '@fastify/cors';

export default fp(async (fastify) => {
    await fastify.register(fastifyCors, {
        origin: process.env.FRONTEND_URL || 'http://localhost:5500',
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    });
});
