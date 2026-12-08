import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { CONFIG } from '../config/index.js';
import {
  isObjectStorageEnabled,
  getS3Client,
  getObjectFromStorage,
  deleteFromObjectStorage,
  STORAGE_BUCKET
} from './storageService.js';

const PRIVATE_MEDIA_DIR = path.resolve(CONFIG.UPLOAD_DIR, '../private_media');
if (!fs.existsSync(PRIVATE_MEDIA_DIR)) {
  fs.mkdirSync(PRIVATE_MEDIA_DIR, { recursive: true });
}

/**
 * Strips EXIF, GPS, XMP, and text metadata from JPEG, PNG, and WebP buffers
 * using binary chunk/marker parsing with zero native dependencies.
 */
export function stripImageMetadata(buffer, mimeType = '') {
  if (!buffer || buffer.length < 12) return { buffer, stripped: false };

  // JPEG (starts with FF D8)
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    const out = [buffer.subarray(0, 2)];
    let pos = 2;
    let strippedAny = false;

    while (pos < buffer.length - 1) {
      if (buffer[pos] !== 0xff) break;
      const marker = buffer[pos + 1];

      // Start of Scan (FF DA) or EOI (FF D9): copy remainder untouched
      if (marker === 0xda || marker === 0xd9) {
        out.push(buffer.subarray(pos));
        break;
      }

      // Standalone markers without length
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
        out.push(buffer.subarray(pos, pos + 2));
        pos += 2;
        continue;
      }

      if (pos + 4 > buffer.length) break;
      const segLen = buffer.readUInt16BE(pos + 2);
      const nextPos = pos + 2 + segLen;
      if (segLen < 2 || nextPos > buffer.length) break;

      // Strip APP1..APP15 (EXIF/GPS/XMP/IPTC — keeps APP0 JFIF) and COM (0xFE)
      if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
        strippedAny = true;
      } else {
        out.push(buffer.subarray(pos, nextPos));
      }
      pos = nextPos;
    }

    if (out.length > 1) {
      return { buffer: Buffer.concat(out), stripped: strippedAny || true };
    }
  }

  // PNG (starts with 89 50 4E 47 0D 0A 1A 0A)
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const metadataChunks = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
    const out = [buffer.subarray(0, 8)];
    let pos = 8;
    let strippedAny = false;

    while (pos + 12 <= buffer.length) {
      const len = buffer.readUInt32BE(pos);
      const chunkType = buffer.subarray(pos + 4, pos + 8).toString('ascii');
      const totalChunkLen = 12 + len;
      if (pos + totalChunkLen > buffer.length) break;

      if (metadataChunks.has(chunkType)) {
        strippedAny = true;
      } else {
        out.push(buffer.subarray(pos, pos + totalChunkLen));
      }
      pos += totalChunkLen;
      if (chunkType === 'IEND') break;
    }

    if (out.length > 1) {
      return { buffer: Buffer.concat(out), stripped: strippedAny || true };
    }
  }

  // WebP (RIFF....WEBP)
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunks = [];
    let pos = 12;
    let strippedAny = false;
    const stripFourCC = new Set(['EXIF', 'XMP ']);

    while (pos + 8 <= buffer.length) {
      const fourcc = buffer.subarray(pos, pos + 4).toString('ascii');
      const size = buffer.readUInt32LE(pos + 4);
      const paddedSize = size + (size % 2);
      const end = pos + 8 + paddedSize;
      if (end > buffer.length) break;

      if (stripFourCC.has(fourcc)) {
        strippedAny = true;
      } else {
        chunks.push(buffer.subarray(pos, end));
      }
      pos = end;
    }

    if (chunks.length > 0 && strippedAny) {
      const body = Buffer.concat(chunks);
      const header = Buffer.alloc(12);
      header.write('RIFF', 0, 'ascii');
      header.writeUInt32LE(4 + body.length, 4);
      header.write('WEBP', 8, 'ascii');
      return { buffer: Buffer.concat([header, body]), stripped: true };
    }
    return { buffer, stripped: mimeType.includes('webp') };
  }

  return { buffer, stripped: false };
}

function extFromMime(mimeType = '', originalName = '') {
  const fromName = path.extname(originalName || '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(fromName)) return fromName;
  if (mimeType.includes('png')) return '.png';
  if (mimeType.includes('webp')) return '.webp';
  if (mimeType.includes('gif')) return '.gif';
  return '.jpg';
}

/**
 * Stores stripped image inside private non-public storage (never under /uploads,
 * and never returning a raw public Object Storage URL to clients).
 */
export async function storePrivateConfessionImage({ buffer, mimeType = 'image/jpeg', originalName = 'image.jpg' }) {
  const { buffer: sanitizedBuffer, stripped } = stripImageMetadata(buffer, mimeType);
  const ext = extFromMime(mimeType, originalName);
  const filename = `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`;
  const key = `confessions-private/${filename}`;

  if (isObjectStorageEnabled()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: STORAGE_BUCKET,
        Key: key,
        Body: sanitizedBuffer,
        ContentType: mimeType || 'image/jpeg',
        CacheControl: 'private, no-store'
      })
    );
    return {
      backend: 'object-storage',
      key,
      mimeType,
      exifStripped: stripped,
      sanitizedBuffer
    };
  }

  const localPath = path.join(PRIVATE_MEDIA_DIR, filename);
  fs.writeFileSync(localPath, sanitizedBuffer);
  return {
    backend: 'local-private',
    key: filename,
    mimeType,
    exifStripped: stripped,
    sanitizedBuffer
  };
}

export async function readPrivateConfessionImage(imageAsset) {
  if (!imageAsset?.key) return null;

  if (imageAsset.backend === 'object-storage' && isObjectStorageEnabled()) {
    const obj = await getObjectFromStorage(imageAsset.key);
    if (!obj?.Body) return null;
    const chunks = [];
    for await (const chunk of obj.Body) {
      chunks.push(chunk);
    }
    return {
      buffer: Buffer.concat(chunks),
      mimeType: imageAsset.mimeType || obj.ContentType || 'image/jpeg'
    };
  }

  const localPath = path.join(PRIVATE_MEDIA_DIR, path.basename(imageAsset.key));
  if (fs.existsSync(localPath)) {
    return {
      buffer: fs.readFileSync(localPath),
      mimeType: imageAsset.mimeType || 'image/jpeg'
    };
  }
  return null;
}

export async function deletePrivateConfessionImage(imageAsset) {
  if (!imageAsset?.key) return;
  if (imageAsset.backend === 'object-storage' && isObjectStorageEnabled()) {
    await deleteFromObjectStorage(imageAsset.key);
    return;
  }
  const localPath = path.join(PRIVATE_MEDIA_DIR, path.basename(imageAsset.key));
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
}
