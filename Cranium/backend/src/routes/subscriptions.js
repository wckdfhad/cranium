import { authenticate } from '../middleware/authenticate.js';

export default async function subscriptionsRoutes(fastify) {

    // ── List active subscriptions ─────────────────────────────────────────────
    fastify.get('/api/subscriptions', { preHandler: authenticate }, async (request) => {
        const subs = await fastify.prisma.subscription.findMany({
            where: { userId: request.user.id, status: 'active' },
            include: {
                book: { select: { id: true, title: true } },
                creatorNote: { select: { id: true, title: true } },
            },
        });
        return subs.map(s => ({
            id: s.id,
            bookId: s.bookId,
            creatorNoteId: s.creatorNoteId,
            title: s.book?.title || s.creatorNote?.title,
            status: s.status,
            createdAt: s.createdAt,
        }));
    });

    // ── Create subscription (called after payment verified) ───────────────────
    fastify.post('/api/subscriptions', { preHandler: authenticate }, async (request, reply) => {
        const { bookId, creatorNoteId, razorpayOrderId, razorpayPaymentId } = request.body || {};

        if (!bookId && !creatorNoteId) {
            return reply.code(400).send({ error: 'bookId or creatorNoteId required' });
        }

        // Prevent duplicate active subscriptions
        const existing = await fastify.prisma.subscription.findFirst({
            where: {
                userId: request.user.id,
                ...(bookId ? { bookId } : { creatorNoteId }),
                status: 'active',
            },
        });
        if (existing) return existing;

        const sub = await fastify.prisma.subscription.create({
            data: {
                userId: request.user.id,
                bookId: bookId || null,
                creatorNoteId: creatorNoteId || null,
                razorpayOrderId: razorpayOrderId || null,
                razorpayPaymentId: razorpayPaymentId || null,
                status: 'active',
            },
        });
        reply.code(201);
        return sub;
    });

    // ── Cancel subscription ────────────────────────────────────────────────────
    fastify.delete('/api/subscriptions/:id', { preHandler: authenticate }, async (request, reply) => {
        const sub = await fastify.prisma.subscription.findFirst({
            where: { id: request.params.id, userId: request.user.id },
        });
        if (!sub) return reply.code(404).send({ error: 'Not found' });

        await fastify.prisma.subscription.update({
            where: { id: sub.id },
            data: { status: 'cancelled' },
        });
        return { ok: true };
    });
}
