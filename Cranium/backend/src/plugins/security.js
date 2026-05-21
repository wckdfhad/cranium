import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';

export default fp(async (fastify) => {

    // ── Security headers ───────────────────────────────────────────────────────
    await fastify.register(helmet, {
        crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow fonts/assets
        contentSecurityPolicy: false,                          // frontend handles its own CSP
    });

    // ── Global rate limit (generous — stops abuse, not normal use) ─────────────
    await fastify.register(rateLimit, {
        global: true,
        max: 100,
        timeWindow: '1 minute',
        errorResponseBuilder: () => ({
            error: 'Too many requests',
            statusCode: 429,
        }),
    });

    // ── Strict limit on auth endpoints ─────────────────────────────────────────
    fastify.addHook('onRoute', (routeOptions) => {
        if (routeOptions.url?.startsWith('/auth/')) {
            routeOptions.config = {
                ...routeOptions.config,
                rateLimit: { max: 20, timeWindow: '1 minute' },
            };
        }
    });
});
