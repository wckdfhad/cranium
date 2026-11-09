import fp from 'fastify-plugin';
import fastifyJwt from '@fastify/jwt';
import fastifyCookie from '@fastify/cookie';
import jwksClient from 'jwks-rsa';

export default fp(async (fastify) => {
    await fastify.register(fastifyCookie);

    // Access token — short-lived (15 min) — for our own JWTs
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

    // Supabase JWKS client for verifying Supabase JWTs
    const supabaseJwks = jwksClient({
        jwksUri: `https://${process.env.SUPABASE_PROJECT_REF}.supabase.co/auth/v1/.well-known/jwks.json`,
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 10,
    });

    function getSupabaseKey(header, callback) {
        supabaseJwks.getSigningKey(header.kid, (err, key) => {
            if (err) return callback(err);
            const signingKey = key.getPublicKey();
            callback(null, signingKey);
        });
    }

    // Decorate fastify with Supabase verification
    fastify.decorate('supabaseVerify', async (token) => {
        return new Promise((resolve, reject) => {
            fastify.jwtVerify(token, {
                key: getSupabaseKey,
                algorithms: ['RS256'],
                audience: 'authenticated',
                issuer: `https://${process.env.SUPABASE_PROJECT_REF}.supabase.co/auth/v1`,
            }, (err, decoded) => {
                if (err) return reject(err);
                resolve(decoded);
            });
        });
    });
});