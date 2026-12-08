import fs from 'fs';
import path from 'path';
import { CONFIG } from '../config/index.js';
import { isObjectStorageEnabled, uploadToObjectStorage, STORAGE_BUCKET } from '../services/storageService.js';

const MIME_MAP = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.py': 'text/x-python',
  '.txt': 'text/plain',
  '.pkt': 'application/octet-stream'
};

async function migrateUploads() {
  if (!isObjectStorageEnabled()) {
    console.error('❌ Neon Object Storage env vars (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3) are not set.');
    process.exit(1);
  }

  if (!fs.existsSync(CONFIG.UPLOAD_DIR)) {
    console.log('No local uploads directory found.');
    return;
  }

  const files = fs.readdirSync(CONFIG.UPLOAD_DIR).filter((f) => f !== '.gitkeep' && !f.startsWith('.'));
  console.log(`📦 Uploading ${files.length} files to Neon Object Storage bucket "${STORAGE_BUCKET}"...`);

  for (const filename of files) {
    const fullPath = path.join(CONFIG.UPLOAD_DIR, filename);
    if (!fs.statSync(fullPath).isFile()) continue;

    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    const buffer = fs.readFileSync(fullPath);

    const url = await uploadToObjectStorage({ buffer, key: filename, contentType });
    console.log(`  ✓ ${filename} -> ${url}`);
  }

  console.log('🎉 All local uploads synced to Neon Object Storage!');
}

migrateUploads().catch((err) => {
  console.error('❌ Upload migration failed:', err);
  process.exit(1);
});
