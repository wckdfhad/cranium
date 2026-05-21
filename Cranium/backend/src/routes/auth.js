import { authenticate } from '../middleware/authenticate.js';

const COOKIE_OPTS = (maxAge) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
});

export default async function authRoutes(fastify) {

    // ── Google callback ────────────────────────────────────────────────────────
    fastify.get('/auth/google/callback', async (request, reply) => {
        try {
            const { token } = await fastify.googleOAuth2.getAccessTokenFromAuthorizationCodeFlow(request);

            // Fetch user profile from Google
            const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: { Authorization: `Bearer ${token.access_token}` },
            });
            const profile = await profileRes.json();

            // Upsert user in DB
            const user = await fastify.prisma.user.upsert({
                where: { googleId: profile.id },
                update: { name: profile.name, avatarUrl: profile.picture },
                create: {
                    googleId: profile.id,
                    email: profile.email,
                    name: profile.name,
                    avatarUrl: profile.picture,
                },
            });

            // Sign tokens
            const accessToken = await reply.accessSign(
                { id: user.id, email: user.email, name: user.name, creator: user.creator, creatorId: user.creatorId },
                { expiresIn: '15m' }
            );
            const refreshToken = await reply.refreshSign(
                { id: user.id },
                { expiresIn: '7d' }
            );

            // Persist refresh token (plain — rotate on use)
            await fastify.prisma.user.update({
                where: { id: user.id },
                data: { refreshToken },
            });

            const base = process.env.FRONTEND_URL || 'http://localhost:5500';
            reply
                .setCookie('access_token', accessToken, COOKIE_OPTS(60 * 15))
                .setCookie('refresh_token', refreshToken, COOKIE_OPTS(60 * 60 * 24 * 7))
                .redirect(`${base}/index.html`);
        } catch (err) {
            fastify.log.error(err);
            const base = process.env.FRONTEND_URL || 'http://localhost:5500';
            reply.redirect(`${base}/auth.html?auth_error=1`);
        }
    });

    // ── Refresh access token ───────────────────────────────────────────────────
    fastify.post('/auth/refresh', async (request, reply) => {
        try {
            const decoded = await request.refreshVerify();
            const user = await fastify.prisma.user.findUnique({ where: { id: decoded.id } });
            if (!user) return reply.code(401).send({ error: 'Unauthorized' });

            const accessToken = await reply.accessSign(
                { id: user.id, email: user.email, name: user.name, creator: user.creator, creatorId: user.creatorId },
                { expiresIn: '15m' }
            );
            reply.setCookie('access_token', accessToken, COOKIE_OPTS(60 * 15));
            return { ok: true };
        } catch {
            return reply.code(401).send({ error: 'Unauthorized' });
        }
    });

    // ── Logout ─────────────────────────────────────────────────────────────────
    fastify.post('/auth/logout', { preHandler: authenticate }, async (request, reply) => {
        await fastify.prisma.user.update({
            where: { id: request.user.id },
            data: { refreshToken: null },
        });
        reply
            .clearCookie('access_token', { path: '/' })
            .clearCookie('refresh_token', { path: '/' });
        return { ok: true };
    });

    // ── Current user ───────────────────────────────────────────────────────────
    fastify.get('/api/me', { preHandler: authenticate }, async (request, reply) => {
        const user = await fastify.prisma.user.findUnique({
            where: { id: request.user.id },
            select: {
                id: true, email: true, name: true, avatarUrl: true,
                creator: true, creatorApplied: true, creatorId: true, createdAt: true,
            },
        });
        if (!user) return reply.code(404).send({ error: 'Not found' });
        return user;
    });

    // ── Update profile ─────────────────────────────────────────────────────────
    fastify.patch('/api/me', { preHandler: authenticate }, async (request, reply) => {
        const { name } = request.body || {};
        const updated = await fastify.prisma.user.update({
            where: { id: request.user.id },
            data: { ...(name && { name }) },
            select: { id: true, email: true, name: true, avatarUrl: true, creator: true, creatorApplied: true, creatorId: true },
        });
        return updated;
    });
}
