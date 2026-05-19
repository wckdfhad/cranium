import { authenticate } from '../middleware/authenticate.js';

export default async function todosRoutes(fastify) {

    // ── Get all todos ──────────────────────────────────────────────────────────
    fastify.get('/api/todos', { preHandler: authenticate }, async (request) => {
        return fastify.prisma.todo.findMany({
            where: { userId: request.user.id },
            orderBy: { createdAt: 'asc' },
        });
    });

    // ── Create todo ────────────────────────────────────────────────────────────
    fastify.post('/api/todos', { preHandler: authenticate }, async (request, reply) => {
        const { text, bookId } = request.body || {};
        if (!text?.trim()) return reply.code(400).send({ error: 'text is required' });

        const todo = await fastify.prisma.todo.create({
            data: {
                userId: request.user.id,
                text: text.trim(),
                bookId: bookId || null,
            },
        });
        reply.code(201);
        return todo;
    });

    // ── Update todo (text or checked) ─────────────────────────────────────────
    fastify.patch('/api/todos/:id', { preHandler: authenticate }, async (request, reply) => {
        const todo = await fastify.prisma.todo.findFirst({
            where: { id: request.params.id, userId: request.user.id },
        });
        if (!todo) return reply.code(404).send({ error: 'Not found' });

        const { text, checked } = request.body || {};
        const updated = await fastify.prisma.todo.update({
            where: { id: todo.id },
            data: {
                ...(text !== undefined && { text }),
                ...(checked !== undefined && { checked }),
            },
        });
        return updated;
    });

    // ── Delete todo ────────────────────────────────────────────────────────────
    fastify.delete('/api/todos/:id', { preHandler: authenticate }, async (request, reply) => {
        const todo = await fastify.prisma.todo.findFirst({
            where: { id: request.params.id, userId: request.user.id },
        });
        if (!todo) return reply.code(404).send({ error: 'Not found' });

        await fastify.prisma.todo.delete({ where: { id: todo.id } });
        return { ok: true };
    });
}
