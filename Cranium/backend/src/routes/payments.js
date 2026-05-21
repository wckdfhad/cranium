import Razorpay from 'razorpay';
import crypto from 'crypto';
import { authenticate } from '../middleware/authenticate.js';

let _razorpay = null;
function getRazorpay() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw new Error('Razorpay is not configured');
    }
    if (!_razorpay) {
        _razorpay = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET,
        });
    }
    return _razorpay;
}

// Convert price (₹) to paise (smallest INR unit)
const toPaise = (price) => Math.round(price * 100);

export default async function paymentsRoutes(fastify) {

    // ── Create Razorpay order ─────────────────────────────────────────────────
    fastify.post('/api/payments/order', { preHandler: authenticate }, async (request, reply) => {
        const { bookId, creatorNoteId } = request.body || {};
        if (!bookId && !creatorNoteId) {
            return reply.code(400).send({ error: 'bookId or creatorNoteId required' });
        }

        let price = 0;
        let label = '';

        if (bookId) {
            // Price from static catalog
            const PRICES = { 1:1.99, 2:2.49, 3:0.99, 4:1.99, 5:2.49, 6:1.49, 7:2.99, 8:2.99 };
            price = PRICES[bookId] || 1.99;
            label = `Book #${bookId}`;
        } else {
            const note = await fastify.prisma.creatorNote.findUnique({ where: { id: creatorNoteId } });
            if (!note) return reply.code(404).send({ error: 'Note not found' });
            price = note.price;
            label = note.title;
        }

        const order = await getRazorpay().orders.create({
            amount: toPaise(price),
            currency: 'INR',
            receipt: `cranium-${Date.now()}`,
            notes: { label },
        });

        return {
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
            keyId: process.env.RAZORPAY_KEY_ID,
            label,
        };
    });

    // ── Verify payment + activate subscription ────────────────────────────────
    fastify.post('/api/payments/verify', { preHandler: authenticate }, async (request, reply) => {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookId, creatorNoteId } = request.body || {};

        // Verify HMAC signature
        const body = `${razorpay_order_id}|${razorpay_payment_id}`;
        const expectedSig = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(body)
            .digest('hex');

        if (expectedSig !== razorpay_signature) {
            return reply.code(400).send({ error: 'Invalid payment signature' });
        }

        // Prevent duplicate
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
                razorpayOrderId: razorpay_order_id,
                razorpayPaymentId: razorpay_payment_id,
                status: 'active',
            },
        });

        reply.code(201);
        return { ok: true, subscriptionId: sub.id };
    });

    // ── Razorpay webhook ──────────────────────────────────────────────────────
    fastify.post('/api/payments/webhook', {
        config: { rawBody: true }, // needed for signature verification
    }, async (request, reply) => {
        const sig = request.headers['x-razorpay-signature'];
        const body = request.rawBody;

        const expected = crypto
            .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
            .update(body)
            .digest('hex');

        if (expected !== sig) {
            return reply.code(400).send({ error: 'Invalid webhook signature' });
        }

        const event = request.body;

        if (event.event === 'payment.captured') {
            fastify.log.info({ paymentId: event.payload.payment.entity.id }, 'Payment captured via webhook');
        }

        if (event.event === 'subscription.cancelled') {
            const orderId = event.payload.subscription.entity.id;
            await fastify.prisma.subscription.updateMany({
                where: { razorpayOrderId: orderId },
                data: { status: 'cancelled' },
            });
        }

        return { ok: true };
    });
}
