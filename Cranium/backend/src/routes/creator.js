import { authenticate } from '../middleware/authenticate.js';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const TAG_MAP = {
    Philosophy: 'tag-blue', Psychology: 'tag-sage', Mathematics: 'tag-rose',
    History: 'tag-amber', Literature: 'tag-blue', Science: 'tag-sage',
    Economics: 'tag-amber', Technology: 'tag-rose',
};

export default async function creatorRoutes(fastify) {

    // ── Apply to become a creator ─────────────────────────────────────────────
    fastify.post('/api/creator/apply', { preHandler: authenticate }, async (request, reply) => {
        await fastify.prisma.user.update({
            where: { id: request.user.id },
            data: { creatorApplied: true },
        });
        return { ok: true };
    });

    // ── Approve creator (self-approval for demo — swap for admin check in prod) ──
    fastify.post('/api/creator/approve', { preHandler: authenticate }, async (request, reply) => {
        const creatorId = `creator-${request.user.id.slice(-8)}-${Date.now()}`;
        const user = await fastify.prisma.user.update({
            where: { id: request.user.id },
            data: { creator: true, creatorId },
            select: { id: true, creator: true, creatorId: true },
        });
        return user;
    });

    // ── Get my creator notes ───────────────────────────────────────────────────
    fastify.get('/api/creator/notes', { preHandler: authenticate }, async (request, reply) => {
        if (!request.user.creator && !request.user.creatorId) {
            return reply.code(403).send({ error: 'Not a creator' });
        }
        const notes = await fastify.prisma.creatorNote.findMany({
            where: { creatorUserId: request.user.id },
            orderBy: { publishedAt: 'desc' },
        });
        return notes.map(n => ({
            ...n,
            pdfUrl: n.pdfKey ? `/api/books/note-${n.id}/pdf` : null,
        }));
    });

    // ── Publish a new creator note (multipart: fields + optional PDF) ──────────
    fastify.post('/api/creator/notes', { preHandler: authenticate }, async (request, reply) => {
        const user = await fastify.prisma.user.findUnique({ where: { id: request.user.id } });
        if (!user?.creator) return reply.code(403).send({ error: 'Not an approved creator' });

        const parts = request.parts();
        const fields = {};
        let pdfKey = null;

        for await (const part of parts) {
            if (part.type === 'file' && part.fieldname === 'pdf') {
                if (part.mimetype !== 'application/pdf') {
                    return reply.code(400).send({ error: 'Only PDF files are allowed' });
                }
                // Stream PDF directly to R2
                const key = `creator-notes/${user.creatorId}/${Date.now()}.pdf`;
                const chunks = [];
                for await (const chunk of part.file) chunks.push(chunk);
                const buffer = Buffer.concat(chunks);
                await fastify.r2.upload(key, buffer);
                pdfKey = key;
            } else if (part.type === 'field') {
                fields[part.fieldname] = part.value;
            }
        }

        const { title, subject, price, content } = fields;
        if (!title?.trim() || !subject || !price) {
            return reply.code(400).send({ error: 'title, subject, and price are required' });
        }
        const parsedPrice = parseFloat(price);
        if (isNaN(parsedPrice) || parsedPrice < 0) {
            return reply.code(400).send({ error: 'price must be a positive number' });
        }

        const note = await fastify.prisma.creatorNote.create({
            data: {
                title: title.trim(),
                author: user.name,
                subject,
                tagClass: TAG_MAP[subject] || 'tag-blue',
                price: parsedPrice,
                pdfKey,
                content: content || '',
                creatorUserId: user.id,
                creatorId: user.creatorId,
            },
        });

        reply.code(201);
        return { ...note, pdfUrl: pdfKey ? `/api/books/note-${note.id}/pdf` : null };
    });

    // ── Give unpublish notice ──────────────────────────────────────────────────
    fastify.patch('/api/creator/notes/:id/unpublish', { preHandler: authenticate }, async (request, reply) => {
        const noteId = parseInt(request.params.id, 10);
        const note = await fastify.prisma.creatorNote.findFirst({
            where: { id: noteId, creatorUserId: request.user.id },
        });
        if (!note) return reply.code(404).send({ error: 'Not found' });

        const updated = await fastify.prisma.creatorNote.update({
            where: { id: noteId },
            data: { unpublishNoticeAt: new Date() },
        });
        return updated;
    });

    // ── Get a creator's public profile ─────────────────────────────────────────
    fastify.get('/api/creator/:creatorId/profile', async (request, reply) => {
        const { creatorId } = request.params;
        const creator = await fastify.prisma.user.findUnique({
            where: { creatorId },
            select: { id: true, name: true, avatarUrl: true, createdAt: true },
        });
        if (!creator) return reply.code(404).send({ error: 'Creator not found' });

        const notes = await fastify.prisma.creatorNote.findMany({
            where: { creatorId, unpublishNoticeAt: null },
            orderBy: { publishedAt: 'desc' },
            select: { id: true, title: true, subject: true, tagClass: true, price: true, publishedAt: true, content: true },
        });

        return {
            ...creator,
            notes: notes.map(n => ({ ...n, pdfUrl: `/api/books/note-${n.id}/pdf` })),
        };
    });
}
