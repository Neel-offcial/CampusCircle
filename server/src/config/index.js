import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env files from server/ and repo root (.env.local takes priority over .env)
const envCandidates = [
  path.resolve(__dirname, '../../.env.local'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env.local'),
  path.resolve(__dirname, '../../../.env')
];

for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

export const CONFIG = {
  PORT: process.env.PORT || 5050,
  JWT_SECRET: process.env.JWT_SECRET || 'campuscircle-super-secret-jwt-key-2026',
  JWT_EXPIRES_IN: '7d',
  UPLOAD_DIR: path.resolve(__dirname, '../../uploads'),
  DATA_DIR: path.resolve(__dirname, '../../data'),
  MAX_FILE_SIZE: 25 * 1024 * 1024, // 25 MB
  ALLOWED_EMAIL_DOMAINS: [
    'atria.edu'
  ],
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || 'BODicIoKG-UoWgHS7HU13Dj4egWbYZm3LwLVkH-VpRgvgrZIC-jIoVxuJLBIBWPBF4G74ULyCm1ZyS8P-FT4w68',
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '976imocpO6cejIt84I3vtNqsZCMFYJCpK-hcW906LLc',
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || 'mailto:campuscircle.atria@gmail.com'
};
