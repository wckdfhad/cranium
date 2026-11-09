import { authenticate } from '../middleware/authenticate.js';

const COOKIE_OPTS = (maxAge) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
});

export default async function authRoutes(fastify) {

    // ── Supabase token exchange ──────────────────────────────────────────────────
    fastify.post('/auth/supabase', async (request, reply) => {
        try {
            const { access_token } = request.body || {};
            if (!access_token) return reply.code(400).send({ error: 'access_token required' });

            // Verify Supabase JWT
            const decoded = await fastify.supabaseVerify(access_token);
            const supabaseId = decoded.sub;
            const email = decoded.email;
            const name = decoded.user_metadata?.full_name || decoded.user_metadata?.name || email?.split('@')[0];
            const avatarUrl = decoded.user_metadata?.avatar_url || decoded.user_metadata?.picture;

            // Upsert user in DB (link by supabaseId)
            const user = await fastify.prisma.user.upsert({
                where: { supabaseId },
                update: { name, avatarUrl, email },
                create: {
                    supabaseId,
                    email,
                    name,
                    avatarUrl,
                },
            });

            // Sign our own tokens
            const accessToken = await reply.accessSign(
                { id: user.id, email: user.email, name: user.name, creator: user.creator, creatorId: user.creatorId },
                { expiresIn: '15m' }
            );
            const refreshToken = await reply.refreshSign(
                { id: user.id },
                { expiresIn: '7d' }
            );

            // Persist refresh token
            await fastify.prisma.user.update({
                where: { id: user.id },
                data: { refreshToken },
            });

            reply
                .setCookie('access_token', accessToken, COOKIE_OPTS(60 * 15))
                .setCookie('refresh_token', refreshToken, COOKIE_OPTS(60 * 60 * 24 * 7))
                .send({ ok: true });

        } catch (err) {
            fastify.log.error(err);
            return reply.code(401).send({ error: 'Invalid Supabase token' });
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