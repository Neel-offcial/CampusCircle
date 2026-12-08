import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { CONFIG } from '../config/index.js';
import { isObjectStorageEnabled, uploadToObjectStorage } from '../services/storageService.js';

if (!fs.existsSync(CONFIG.UPLOAD_DIR)) {
  fs.mkdirSync(CONFIG.UPLOAD_DIR, { recursive: true });
}

function makeUniqueFilename(originalname) {
  const ext = path.extname(originalname);
  const cleanName = path.basename(originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${Date.now()}-${uuidv4().substring(0, 8)}-${cleanName}${ext}`;
}

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, CONFIG.UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, makeUniqueFilename(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  const allowedExts = [
    '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx',
    '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp',
    '.zip', '.rar', '.7z', '.tar', '.gz',
    '.txt', '.md', '.py', '.js', '.jsx', '.ts', '.tsx', '.html', '.css', '.c', '.cpp', '.java'
  ];

  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${ext} is not supported. Please upload academic documents, archives, or code files.`), false);
  }
};

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CONFIG.MAX_FILE_SIZE },
  fileFilter
});

const diskUpload = multer({
  storage: diskStorage,
  limits: { fileSize: CONFIG.MAX_FILE_SIZE },
  fileFilter
});

export const upload = {
  single(fieldName) {
    return (req, res, next) => {
      const useCloud = isObjectStorageEnabled();
      const handler = (useCloud ? memoryUpload : diskUpload).single(fieldName);

      handler(req, res, async (err) => {
        if (err) return next(err);
        if (!req.file) return next();

        try {
          if (useCloud) {
            const filename = makeUniqueFilename(req.file.originalname);
            const publicUrl = await uploadToObjectStorage({
              buffer: req.file.buffer,
              key: filename,
              contentType: req.file.mimetype
            });
            req.file.filename = filename;
            req.file.storageUrl = publicUrl;
          } else {
            req.file.storageUrl = `/uploads/${req.file.filename}`;
          }
          return next();
        } catch (uploadErr) {
          console.error('[Upload] Cloud storage error:', uploadErr);
          return next(uploadErr);
        }
      });
    };
  }
};
