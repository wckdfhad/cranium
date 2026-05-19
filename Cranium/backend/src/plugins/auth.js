import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import fastifyCookie from '@fastify/cookie';

export default fp(async (fastify) => {
    await fastify.register(fastifyCookie);

    // Access token — short-lived (15 min)
    await fastify.register(fastifyJwt, {
        secret: process.env.JWT_ACCESS_SECRET,
        namespace: 'access',
        jwtVerify: 'accessVerify',
        jwtSign: 'accessSign',
        cookie: { cookieName: 'access_token', signed: false },
    });

    // Refresh token — long-lived (7 days)
    await fastify.register(fastifyJwt, {
        secret: process.env.JWT_REFRESH_SECRET,
        namespace: 'refresh',
        jwtVerify: 'refreshVerify',
        jwtSign: 'refreshSign',
        cookie: { cookieName: 'refresh_token', signed: false },
    });
});
