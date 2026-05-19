import { authenticate } from '../middleware/authenticate.js';

// Built-in catalog — mirrors the BOOKS array in index.html
const BUILT_IN_BOOKS = [
    { id: 1,  title: 'The Structure of Scientific Revolutions', author: 'Thomas S. Kuhn',        subject: 'Science',     tagClass: 'tag-sage',  price: 1.99, pdfKey: 'books/1.pdf',  content: 'Kuhn\'s landmark work introduced the concept of paradigm shifts...' },
    { id: 2,  title: 'Thinking, Fast and Slow',                 author: 'Daniel Kahneman',       subject: 'Psychology',  tagClass: 'tag-blue',  price: 2.49, pdfKey: 'books/2.pdf',  content: 'Kahneman explores the two systems that drive the way we think...' },
    { id: 3,  title: 'Meditations',                             author: 'Marcus Aurelius',       subject: 'Philosophy',  tagClass: 'tag-amber', price: 0.99, pdfKey: 'books/3.pdf',  content: 'Written as a personal journal, Meditations is a series of reflections...' },
    { id: 4,  title: 'The Wealth of Nations',                   author: 'Adam Smith',            subject: 'Economics',   tagClass: 'tag-rose',  price: 1.99, pdfKey: 'books/4.pdf',  content: 'Smith\'s magnum opus laid the foundations of classical economics...' },
    { id: 5,  title: 'A Brief History of Time',                 author: 'Stephen Hawking',       subject: 'Science',     tagClass: 'tag-sage',  price: 2.49, pdfKey: 'books/5.pdf',  content: 'Hawking takes us on a journey through space and time...' },
    { id: 6,  title: 'Crime and Punishment',                    author: 'Fyodor Dostoevsky',     subject: 'Literature',  tagClass: 'tag-blue',  price: 1.49, pdfKey: 'books/6.pdf',  content: 'The story of Raskolnikov, a destitute former student in Saint Petersburg...' },
    { id: 7,  title: 'Sapiens: A Brief History of Humankind',   author: 'Yuval Noah Harari',     subject: 'History',     tagClass: 'tag-amber', price: 2.99, pdfKey: 'books/7.pdf',  content: 'Harari surveys the entire history of humankind...' },
    { id: 8,  title: 'Gödel, Escher, Bach',                     author: 'Douglas R. Hofstadter', subject: 'Mathematics', tagClass: 'tag-rose',  price: 2.99, pdfKey: 'books/8.pdf',  content: 'A Pulitzer Prize-winning exploration of minds, machines, and meaning...' },
];

export default async function booksRoutes(fastify) {

    // ── List all books + creator notes ────────────────────────────────────────
    fastify.get('/api/books', { preHandler: authenticate }, async (request) => {
        const userId = request.user.id;

        // Get user's active subscription IDs
        const subs = await fastify.prisma.subscription.findMany({
            where: { userId, status: 'active' },
            select: { bookId: true, creatorNoteId: true },
        });
        const subbedBookIds = new Set(subs.map(s => s.bookId).filter(Boolean));
        const subbedNoteIds = new Set(subs.map(s => s.creatorNoteId).filter(Boolean));

        // Creator notes from DB
        const creatorNotes = await fastify.prisma.creatorNote.findMany({
            where: { unpublishNoticeAt: null },
            include: { creator: { select: { name: true } } },
        });

        const books = BUILT_IN_BOOKS.map(b => ({
            ...b,
            subscribed: subbedBookIds.has(b.id),
            isCreatorNote: false,
        }));

        const notes = creatorNotes.map(n => ({
            id: n.id,
            title: n.title,
            author: n.author,
            subject: n.subject,
            tagClass: n.tagClass,
            price: n.price,
            content: n.content,
            isCreatorNote: true,
            creatorId: n.creatorId,
            publishedAt: n.publishedAt.toISOString().slice(0, 10),
            unpublishNoticeAt: n.unpublishNoticeAt,
            subscribed: subbedNoteIds.has(n.id),
            pdfUrl: n.pdfKey ? `/api/books/note-${n.id}/pdf` : null,
        }));

        return [...books, ...notes];
    });

    // ── Stream PDF — built-in book ─────────────────────────────────────────────
    fastify.get('/api/books/:id/pdf', { preHandler: authenticate }, async (request, reply) => {
        const bookId = parseInt(request.params.id, 10);
        if (isNaN(bookId)) return reply.code(400).send({ error: 'Invalid book ID' });

        const userId = request.user.id;

        // Check subscription
        const sub = await fastify.prisma.subscription.findFirst({
            where: { userId, bookId, status: 'active' },
        });
        if (!sub) return reply.code(403).send({ error: 'Not subscribed' });

        const book = BUILT_IN_BOOKS.find(b => b.id === bookId);
        if (!book) return reply.code(404).send({ error: 'Not found' });

        try {
            const url = await fastify.r2.signedUrl(book.pdfKey);
            return reply.redirect(url);
        } catch {
            return reply.code(500).send({ error: 'Could not load PDF' });
        }
    });

    // ── Stream PDF — creator note ──────────────────────────────────────────────
    fastify.get('/api/books/note-:id/pdf', { preHandler: authenticate }, async (request, reply) => {
        const noteId = parseInt(request.params.id, 10);
        if (isNaN(noteId)) return reply.code(400).send({ error: 'Invalid note ID' });

        const userId = request.user.id;
        const note = await fastify.prisma.creatorNote.findUnique({ where: { id: noteId } });
        if (!note || !note.pdfKey) return reply.code(404).send({ error: 'Not found' });

        // Allow access if subscribed OR the creator themselves
        const isOwner = note.creatorUserId === userId;
        if (!isOwner) {
            const sub = await fastify.prisma.subscription.findFirst({
                where: { userId, creatorNoteId: noteId, status: 'active' },
            });
            if (!sub) return reply.code(403).send({ error: 'Not subscribed' });
        }

        try {
            const url = await fastify.r2.signedUrl(note.pdfKey);
            return reply.redirect(url);
        } catch {
            return reply.code(500).send({ error: 'Could not load PDF' });
        }
    });
}
