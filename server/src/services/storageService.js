import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand
} from '@aws-sdk/client-s3';

export const STORAGE_BUCKET = process.env.NEON_STORAGE_BUCKET || 'campuscircle-uploads';

export function isObjectStorageEnabled() {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ENDPOINT_URL_S3
  );
}

let cachedClient = null;

export function getS3Client() {
  if (!isObjectStorageEnabled()) return null;
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: process.env.AWS_REGION || 'ap-southeast-1',
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
      }
    });
  }
  return cachedClient;
}

export function getPublicObjectUrl(key) {
  const endpoint = (process.env.AWS_ENDPOINT_URL_S3 || '').replace(/\/+$/, '');
  const safeKey = String(key || '').replace(/^\/+/, '');
  if (!endpoint) return `/uploads/${safeKey}`;
  return `${endpoint}/${STORAGE_BUCKET}/${safeKey}`;
}

export async function uploadToObjectStorage({ buffer, key, contentType }) {
  const client = getS3Client();
  if (!client) {
    throw new Error('Neon Object Storage is not configured.');
  }

  await client.send(
    new PutObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType || 'application/octet-stream',
      CacheControl: 'public, max-age=31536000, immutable'
    })
  );

  return getPublicObjectUrl(key);
}

export async function getObjectFromStorage(key) {
  const client = getS3Client();
  if (!client) return null;

  return client.send(
    new GetObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key
    })
  );
}

export async function deleteFromObjectStorage(key) {
  const client = getS3Client();
  if (!client || !key) return;
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: STORAGE_BUCKET,
        Key: key
      })
    );
  } catch (err) {
    console.warn(`[Storage] Failed to delete object ${key}:`, err.message);
  }
}
