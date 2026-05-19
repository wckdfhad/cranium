/**
 * authenticate — preHandler hook that verifies the access token cookie.
 * Decorates request.user with { id, email, name, creator, creatorId }.
 * Returns 401 if missing or expired.
 */
export async function authenticate(request, reply) {
    try {
        await request.accessVerify();
    } catch (err) {
        // Access token expired — try refreshing automatically
        try {
            const decoded = await request.refreshVerify();
            const user = await request.server.prisma.user.findUnique({
                where: { id: decoded.id },
                select: { id: true, email: true, name: true, creator: true, creatorId: true, refreshToken: true },
            });
            if (!user) return reply.code(401).send({ error: 'Unauthorized' });

            // Issue a fresh access token
            const newAccessToken = await reply.accessSign(
                { id: user.id, email: user.email, name: user.name, creator: user.creator, creatorId: user.creatorId },
                { expiresIn: '15m' }
            );
            reply.setCookie('access_token', newAccessToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 15,
            });
            request.user = user;
            return;
        } catch {
            return reply.code(401).send({ error: 'Unauthorized' });
        }
    }
    request.user = request.user; // already set by jwtVerify
}
