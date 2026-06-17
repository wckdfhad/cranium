import fp from 'fastify-plugin';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let _r2 = null;
function getR2() {
    if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
        throw new Error('Cloudflare R2 is not configured');
    }
    if (!_r2) {
        _r2 = new S3Client({
            region: 'auto',
            endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
            credentials: {
                accessKeyId: process.env.R2_ACCESS_KEY_ID,
                secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
            },
        });
    }
    return _r2;
}

const BUCKET = process.env.R2_BUCKET_NAME || 'cranium-pdfs';

export default fp(async (fastify) => {
    fastify.decorate('r2', {
        /**
         * Upload a buffer/stream to R2.
         * @param {string} key   - Object key e.g. "books/1.pdf"
         * @param {Buffer} body  - File content
         */
        async upload(key, body) {
            await getR2().send(new PutObjectCommand({
                Bucket: BUCKET,
                Key: key,
                Body: body,
                ContentType: 'application/pdf',
            }));
        },

        /**
         * Get a readable stream from R2.
         */
        async getStream(key) {
            const res = await getR2().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
            return res.Body;
        },

        /**
         * Generate a short-lived signed URL (1 hour) for direct browser access.
         */
        async signedUrl(key, expiresIn = 3600) {
            return getSignedUrl(getR2(), new GetObjectCommand({ Bucket: BUCKET, Key: key }), { expiresIn });
        },

        /**
         * Delete an object from R2.
         */
        async delete(key) {
            await getR2().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
        },
    });
});
